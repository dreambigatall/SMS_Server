import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { RecordStatus } from '../../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import {
  AppBadRequestException,
  AppConflictException,
} from '../../../../common/errors/app-exceptions';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../../../roles/permission-keys';
import { AcademicTerm } from '../../entities/academic-term.entity';
import { AcademicYear } from '../../entities/academic-year.entity';
import { ExamAttemptAnswer } from '../../entities/exam-attempt-answer.entity';
import { ExamAttemptEvent } from '../../entities/exam-attempt-event.entity';
import { ExamAttempt } from '../../entities/exam-attempt.entity';
import { OnlineExamQuestion } from '../../entities/online-exam-question.entity';
import { OnlineExamSection } from '../../entities/online-exam-section.entity';
import { OnlineExam } from '../../entities/online-exam.entity';
import { Section } from '../../entities/section.entity';
import { Subject } from '../../entities/subject.entity';
import { TeacherAssignment } from '../../entities/teacher-assignment.entity';
import {
  CreateOnlineExamDto,
  GradeAttemptDto,
  OnlineExamsQueryDto,
  ReplaceOnlineExamQuestionsDto,
  UpdateOnlineExamDto,
  UpdateOnlineExamStatusDto,
  UpdateSebSettingsDto,
  GenerateSebConfigDto,
} from '../dto/online-exam.dto';
import {
  AttemptGradingStatus,
  ExamAttemptEventType,
  ExamAttemptStatus,
  OnlineExamStatus,
  ResultsVisibility,
} from '../enums/online-exam.enums';
import { roundPoints } from './online-exam-grading';
import { prepareQuestionInput } from './question-input';
import { OnlineExamAttemptsService } from './online-exam-attempts.service';
import { createHash } from 'crypto';
import { OnlineExamSebConfig } from '../../entities/online-exam-seb-config.entity';
import { normalizeSebKey } from '../seb/seb-verification';
import { SebService } from '../seb/seb.service';
import {
  buildExamSebSettings,
  computeConfigKey,
  packSebFile,
} from '../seb/seb-config-generator';

const ALLOWED_TRANSITIONS: Record<OnlineExamStatus, OnlineExamStatus[]> = {
  [OnlineExamStatus.DRAFT]: [
    OnlineExamStatus.PUBLISHED,
    OnlineExamStatus.ARCHIVED,
  ],
  [OnlineExamStatus.PUBLISHED]: [
    OnlineExamStatus.DRAFT,
    OnlineExamStatus.CLOSED,
  ],
  [OnlineExamStatus.CLOSED]: [
    OnlineExamStatus.PUBLISHED,
    OnlineExamStatus.ARCHIVED,
  ],
  [OnlineExamStatus.ARCHIVED]: [],
};

/** Fields a teacher may still change once students can see the exam. */
const EDITABLE_AFTER_PUBLISH: Array<keyof UpdateOnlineExamDto> = [
  'title',
  'instructions',
  'closesAt',
  'resultsVisibility',
];
const EDITABLE_AFTER_CLOSE: Array<keyof UpdateOnlineExamDto> = [
  'title',
  'instructions',
  'resultsVisibility',
];

@Injectable()
export class OnlineExamsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly attempts: OnlineExamAttemptsService,
    private readonly seb: SebService,
  ) {}

  async list(user: CurrentUser, query: OnlineExamsQueryDto) {
    const exams = await this.dataSource.getRepository(OnlineExam).find({
      where: {
        schoolId: user.schoolId,
        deletedAt: IsNull(),
        ...(this.canManageAll(user) ? {} : { createdByUserId: user.userId }),
        ...(query.academicYearId
          ? { academicYearId: query.academicYearId }
          : {}),
        ...(query.subjectId ? { subjectId: query.subjectId } : {}),
        ...(query.status ? { examStatus: query.status } : {}),
      },
      relations: {
        subject: true,
        academicYear: true,
        academicTerm: true,
        createdByUser: true,
        sections: { section: { classLevel: true, stream: true } },
      },
      order: { opensAt: 'DESC', createdAt: 'DESC' },
    });

    const ids = exams.map((e) => e.id);
    const [questionCounts, attemptCounts] = await Promise.all([
      this.attempts.countQuestions(ids),
      this.countAttempts(ids),
    ]);
    return exams.map((exam) => ({
      ...this.toExamSummary(exam),
      questionCount: questionCounts.get(exam.id) ?? 0,
      attemptCount: attemptCounts.get(exam.id) ?? 0,
    }));
  }

  async create(user: CurrentUser, dto: CreateOnlineExamDto) {
    this.assertWindow(new Date(dto.opensAt), new Date(dto.closesAt));
    const sectionIds = [...new Set(dto.sectionIds)];
    await this.assertCanTarget(user, {
      subjectId: dto.subjectId,
      academicYearId: dto.academicYearId,
      academicTermId: dto.academicTermId ?? null,
      sectionIds,
    });

    const examId = await this.dataSource.transaction(async (manager) => {
      const exam = await manager.getRepository(OnlineExam).save(
        manager.getRepository(OnlineExam).create({
          schoolId: user.schoolId,
          subjectId: dto.subjectId,
          academicYearId: dto.academicYearId,
          academicTermId: dto.academicTermId ?? null,
          title: dto.title.trim(),
          instructions: dto.instructions?.trim() || null,
          opensAt: new Date(dto.opensAt),
          closesAt: new Date(dto.closesAt),
          durationMinutes: dto.durationMinutes,
          maxAttempts: dto.maxAttempts ?? 1,
          shuffleQuestions: dto.shuffleQuestions ?? false,
          shuffleOptions: dto.shuffleOptions ?? false,
          resultsVisibility:
            dto.resultsVisibility ?? ResultsVisibility.AFTER_CLOSE,
          examStatus: OnlineExamStatus.DRAFT,
          totalPoints: '0.00',
          createdByUserId: user.userId,
          status: RecordStatus.ACTIVE,
          createdById: user.userId,
        }),
      );
      await manager.getRepository(OnlineExamSection).save(
        sectionIds.map((sectionId) =>
          manager.getRepository(OnlineExamSection).create({
            examId: exam.id,
            sectionId,
            status: RecordStatus.ACTIVE,
            createdById: user.userId,
          }),
        ),
      );
      return exam.id;
    });

    return this.getDetail(user, examId);
  }

  /** Full exam including answer keys. Staff only. */
  async getDetail(user: CurrentUser, examId: string) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const [questions, attemptCount] = await Promise.all([
      this.attempts.loadQuestions(this.dataSource.manager, exam.id),
      this.dataSource
        .getRepository(ExamAttempt)
        .count({ where: { examId: exam.id, deletedAt: IsNull() } }),
    ]);
    return {
      ...this.toExamSummary(exam),
      questionCount: questions.length,
      attemptCount,
      questions: questions.map((q) => ({
        id: q.id,
        position: q.position,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        correctOptionIds: q.answerKey.correctOptionIds ?? [],
        acceptedAnswers: q.answerKey.acceptedAnswers ?? [],
        points: Number(q.points),
        explanation: q.explanation ?? null,
      })),
    };
  }

  async update(user: CurrentUser, examId: string, dto: UpdateOnlineExamDto) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const provided = (
      Object.keys(dto) as Array<keyof UpdateOnlineExamDto>
    ).filter((key) => dto[key] !== undefined);

    const allowed =
      exam.examStatus === OnlineExamStatus.DRAFT
        ? null
        : exam.examStatus === OnlineExamStatus.PUBLISHED
          ? EDITABLE_AFTER_PUBLISH
          : EDITABLE_AFTER_CLOSE;
    const blocked = allowed
      ? provided.filter((key) => !allowed.includes(key))
      : [];
    if (blocked.length) {
      throw new AppConflictException(
        `These fields can't change once the exam is ${exam.examStatus.toLowerCase()}`,
        AppErrorCodes.ONLINE_EXAM_LOCKED,
        { fields: blocked },
      );
    }

    const opensAt = dto.opensAt ? new Date(dto.opensAt) : exam.opensAt;
    const closesAt = dto.closesAt ? new Date(dto.closesAt) : exam.closesAt;
    if (dto.opensAt || dto.closesAt) this.assertWindow(opensAt, closesAt);

    const subjectId = dto.subjectId ?? exam.subjectId;
    const sectionIds = dto.sectionIds
      ? [...new Set(dto.sectionIds)]
      : (exam.sections ?? [])
          .filter((s) => !s.deletedAt)
          .map((s) => s.sectionId);
    const academicTermId =
      dto.academicTermId !== undefined
        ? dto.academicTermId
        : exam.academicTermId;
    if (dto.subjectId || dto.sectionIds || dto.academicTermId !== undefined) {
      await this.assertCanTarget(user, {
        subjectId,
        academicYearId: exam.academicYearId,
        academicTermId: academicTermId ?? null,
        sectionIds,
      });
    }

    await this.dataSource.transaction(async (manager) => {
      // update() with explicit columns: the loaded relation objects on
      // `exam` would otherwise override changed foreign keys on save().
      await manager.getRepository(OnlineExam).update(
        { id: exam.id },
        {
          subjectId,
          academicTermId: academicTermId ?? null,
          opensAt,
          closesAt,
          updatedById: user.userId,
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.instructions !== undefined
            ? { instructions: dto.instructions?.trim() || null }
            : {}),
          ...(dto.durationMinutes !== undefined
            ? { durationMinutes: dto.durationMinutes }
            : {}),
          ...(dto.maxAttempts !== undefined
            ? { maxAttempts: dto.maxAttempts }
            : {}),
          ...(dto.shuffleQuestions !== undefined
            ? { shuffleQuestions: dto.shuffleQuestions }
            : {}),
          ...(dto.shuffleOptions !== undefined
            ? { shuffleOptions: dto.shuffleOptions }
            : {}),
          ...(dto.resultsVisibility !== undefined
            ? { resultsVisibility: dto.resultsVisibility }
            : {}),
        },
      );

      if (dto.sectionIds) {
        await manager
          .getRepository(OnlineExamSection)
          .delete({ examId: exam.id });
        await manager.getRepository(OnlineExamSection).save(
          sectionIds.map((sectionId) =>
            manager.getRepository(OnlineExamSection).create({
              examId: exam.id,
              sectionId,
              status: RecordStatus.ACTIVE,
              createdById: user.userId,
            }),
          ),
        );
      }
    });

    return this.getDetail(user, exam.id);
  }

  /** Replaces the full question list. Only while the exam is a draft. */
  async replaceQuestions(
    user: CurrentUser,
    examId: string,
    dto: ReplaceOnlineExamQuestionsDto,
  ) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    if (exam.examStatus !== OnlineExamStatus.DRAFT) {
      throw new AppConflictException(
        'Questions can only be edited while the exam is a draft',
        AppErrorCodes.ONLINE_EXAM_LOCKED,
      );
    }

    const prepared = dto.questions.map((q, index) =>
      prepareQuestionInput(q, index),
    );
    const total = roundPoints(prepared.reduce((sum, q) => sum + q.points, 0));

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(OnlineExamQuestion);
      // Safe to hard-delete: drafts never have attempts (see updateStatus).
      await repo.delete({ examId: exam.id });
      if (prepared.length) {
        await repo.save(
          prepared.map((q, index) =>
            repo.create({
              examId: exam.id,
              position: index + 1,
              type: q.type,
              prompt: q.prompt,
              options: q.options,
              answerKey: q.answerKey,
              points: q.points.toFixed(2),
              explanation: q.explanation,
              status: RecordStatus.ACTIVE,
              createdById: user.userId,
            }),
          ),
        );
      }
      await manager
        .getRepository(OnlineExam)
        .update(
          { id: exam.id },
          { totalPoints: total.toFixed(2), updatedById: user.userId },
        );
    });

    return this.getDetail(user, exam.id);
  }

  async updateStatus(
    user: CurrentUser,
    examId: string,
    dto: UpdateOnlineExamStatusDto,
  ) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const next = dto.status;
    if (exam.examStatus === next) return this.getDetail(user, exam.id);
    if (!ALLOWED_TRANSITIONS[exam.examStatus].includes(next)) {
      throw new AppBadRequestException(
        `Can't move an exam from ${exam.examStatus} to ${next}`,
        AppErrorCodes.INVALID_STATUS_TRANSITION,
        { current: exam.examStatus, next },
      );
    }

    const now = new Date();
    if (next === OnlineExamStatus.PUBLISHED) {
      const count = (await this.attempts.countQuestions([exam.id])).get(
        exam.id,
      );
      if (!count) {
        throw new AppBadRequestException(
          'Add at least one question before publishing',
          AppErrorCodes.ONLINE_EXAM_NOT_READY,
        );
      }
      if (exam.closesAt <= now) {
        throw new AppBadRequestException(
          'The closing time has passed. Move it later before publishing.',
          AppErrorCodes.ONLINE_EXAM_NOT_READY,
        );
      }
      if (exam.sebRequired) await this.assertSebReady(exam);
    }
    if (
      exam.examStatus === OnlineExamStatus.PUBLISHED &&
      next === OnlineExamStatus.DRAFT
    ) {
      const attempts = await this.dataSource
        .getRepository(ExamAttempt)
        .count({ where: { examId: exam.id, deletedAt: IsNull() } });
      if (attempts) {
        throw new AppConflictException(
          'Students have already started this exam; close it instead',
          AppErrorCodes.ONLINE_EXAM_LOCKED,
          { attempts },
        );
      }
    }

    await this.dataSource.getRepository(OnlineExam).update(
      { id: exam.id },
      {
        examStatus: next,
        updatedById: user.userId,
        ...(next === OnlineExamStatus.PUBLISHED && !exam.publishedAt
          ? { publishedAt: now }
          : {}),
      },
    );
    if (next === OnlineExamStatus.CLOSED) {
      await this.attempts.finalizeAllInProgress(exam.id);
    }
    return this.getDetail(user, exam.id);
  }

  // ------------------------------------------------------- Safe Exam Browser

  async getSebSettings(user: CurrentUser, examId: string) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const file = await this.dataSource
      .getRepository(OnlineExamSebConfig)
      .findOne({ where: { examId: exam.id } });
    return {
      examId: exam.id,
      sebRequired: exam.sebRequired,
      configKeys: exam.sebConfigKeys ?? [],
      browserExamKeys: exam.sebBrowserExamKeys ?? [],
      configFile: file
        ? {
            fileName: file.fileName,
            sizeBytes: file.sizeBytes,
            sha256: file.sha256,
            updatedAt: file.updatedAt,
            generated: file.generated ?? false,
            configKey: file.configKey ?? null,
            generatorOptions: file.generatorOptions ?? null,
          }
        : null,
      ...this.seb.sebUrlsFor(exam.id),
    };
  }

  async updateSebSettings(
    user: CurrentUser,
    examId: string,
    dto: UpdateSebSettingsDto,
  ) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    this.assertSebEditable(exam);

    const configKeys = dto.configKeys
      ? [...new Set(dto.configKeys.map(normalizeSebKey))]
      : exam.sebConfigKeys;
    const browserExamKeys = dto.browserExamKeys
      ? [...new Set(dto.browserExamKeys.map(normalizeSebKey))]
      : exam.sebBrowserExamKeys;
    const sebRequired = dto.sebRequired ?? exam.sebRequired;

    // A published exam must stay takeable: don't allow switching SEB on (or
    // removing the last key) unless it's fully configured.
    if (exam.examStatus === OnlineExamStatus.PUBLISHED && sebRequired) {
      await this.assertSebReady({
        ...exam,
        sebConfigKeys: configKeys,
        sebBrowserExamKeys: browserExamKeys,
      });
    }

    await this.dataSource.getRepository(OnlineExam).update(
      { id: exam.id },
      {
        sebRequired,
        sebConfigKeys: configKeys,
        sebBrowserExamKeys: browserExamKeys,
        updatedById: user.userId,
      },
    );
    return this.getSebSettings(user, exam.id);
  }

  async uploadSebConfig(
    user: CurrentUser,
    examId: string,
    file: { originalname?: string; buffer?: Buffer; size?: number } | undefined,
  ) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    this.assertSebEditable(exam);
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose a .seb file to upload');
    }
    const fileName = (file.originalname || 'exam.seb').slice(0, 200);
    if (!/\.seb$/i.test(fileName)) {
      throw new BadRequestException('The file must have a .seb extension');
    }

    const repo = this.dataSource.getRepository(OnlineExamSebConfig);
    const existing = await repo.findOne({ where: { examId: exam.id } });
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(OnlineExamSebConfig).save(
        repo.create({
          ...(existing ? { id: existing.id } : {}),
          examId: exam.id,
          fileName,
          content: file.buffer,
          sizeBytes: file.buffer!.length,
          sha256: createHash('sha256').update(file.buffer!).digest('hex'),
          uploadedById: user.userId,
          generated: false,
          configKey: null,
          generatorOptions: null,
        }),
      );
      // A key we generated for the old file no longer matches anything.
      await this.dropGeneratedKey(manager, exam, existing?.configKey);
    });
    return this.getSebSettings(user, exam.id);
  }

  /**
   * Builds the exam's .seb file on the server and registers its Config Key,
   * so teachers don't need the SEB Config Tool.
   */
  async generateSebConfig(
    user: CurrentUser,
    examId: string,
    dto: GenerateSebConfigDto,
    apiBaseUrl: string,
  ) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    this.assertSebEditable(exam);
    const urls = this.seb.sebUrlsFor(exam.id);
    if (!urls.examStartUrl || !urls.quitUrl) {
      throw new AppBadRequestException(
        'Set PUBLIC_APP_URL on the API server so the exam file can point to the app',
        AppErrorCodes.SEB_NOT_CONFIGURED,
      );
    }

    const options = {
      restrictUrls: dto.restrictUrls ?? false,
      allowSpellCheck: dto.allowSpellCheck ?? false,
      allowReload: dto.allowReload ?? true,
    };
    const apiHost = new URL(this.seb.publicApiUrl ?? apiBaseUrl).host;
    const appHosts = urls.appOrigins.map((o) => new URL(o).host);
    const settings = buildExamSebSettings({
      startUrl: urls.examStartUrl,
      quitUrl: urls.quitUrl,
      allowedHosts: [...appHosts, apiHost],
      originatorVersion: 'SchoolHub_SEB_Generator_1.0',
      ...options,
    });
    const content = packSebFile(settings);
    const configKey = computeConfigKey(settings);
    const fileName = `${exam.title.replace(/[^\w-]+/g, '_').slice(0, 60) || 'exam'}.seb`;

    const repo = this.dataSource.getRepository(OnlineExamSebConfig);
    const existing = await repo.findOne({ where: { examId: exam.id } });
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(OnlineExamSebConfig).save(
        repo.create({
          ...(existing ? { id: existing.id } : {}),
          examId: exam.id,
          fileName,
          content,
          sizeBytes: content.length,
          sha256: createHash('sha256').update(content).digest('hex'),
          uploadedById: user.userId,
          generated: true,
          configKey,
          generatorOptions: options,
        }),
      );
      const keys = (exam.sebConfigKeys ?? []).filter(
        (k) => k !== existing?.configKey,
      );
      await manager.getRepository(OnlineExam).update(
        { id: exam.id },
        {
          sebConfigKeys: [...new Set([...keys, configKey])],
          updatedById: user.userId,
          ...(dto.requireSeb ? { sebRequired: true } : {}),
        },
      );
    });
    return this.getSebSettings(user, exam.id);
  }

  private async dropGeneratedKey(
    manager: EntityManager,
    exam: OnlineExam,
    generatedKey: string | null | undefined,
  ) {
    if (!generatedKey || !exam.sebConfigKeys?.includes(generatedKey)) return;
    await manager
      .getRepository(OnlineExam)
      .update(
        { id: exam.id },
        { sebConfigKeys: exam.sebConfigKeys.filter((k) => k !== generatedKey) },
      );
  }

  /** Staff download of the exam's current .seb file. */
  async downloadSebConfig(user: CurrentUser, examId: string) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const file = await this.dataSource
      .getRepository(OnlineExamSebConfig)
      .createQueryBuilder('f')
      .addSelect('f.content')
      .where('f.examId = :examId', { examId: exam.id })
      .getOne();
    if (!file) throw new NotFoundException('This exam has no .seb file yet');
    return { fileName: file.fileName, content: file.content };
  }

  async removeSebConfig(user: CurrentUser, examId: string) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    this.assertSebEditable(exam);
    if (exam.sebRequired && exam.examStatus === OnlineExamStatus.PUBLISHED) {
      throw new AppConflictException(
        'Turn off "Require Safe Exam Browser" before removing the config file of a published exam',
        AppErrorCodes.ONLINE_EXAM_LOCKED,
      );
    }
    const existing = await this.dataSource
      .getRepository(OnlineExamSebConfig)
      .findOne({ where: { examId: exam.id } });
    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(OnlineExamSebConfig)
        .delete({ examId: exam.id });
      await this.dropGeneratedKey(manager, exam, existing?.configKey);
    });
    return this.getSebSettings(user, exam.id);
  }

  private assertSebEditable(exam: OnlineExam) {
    if (
      exam.examStatus === OnlineExamStatus.CLOSED ||
      exam.examStatus === OnlineExamStatus.ARCHIVED
    ) {
      throw new AppConflictException(
        'Safe Exam Browser settings can no longer change for a closed exam',
        AppErrorCodes.ONLINE_EXAM_LOCKED,
      );
    }
  }

  private async assertSebReady(
    exam: Pick<OnlineExam, 'id' | 'sebConfigKeys' | 'sebBrowserExamKeys'>,
  ) {
    const hasKeys =
      (exam.sebConfigKeys?.length ?? 0) +
        (exam.sebBrowserExamKeys?.length ?? 0) >
      0;
    const hasFile = await this.dataSource
      .getRepository(OnlineExamSebConfig)
      .exists({ where: { examId: exam.id } });
    if (!hasKeys || !hasFile) {
      throw new AppBadRequestException(
        'Upload the .seb file and add its Config Key before requiring Safe Exam Browser',
        AppErrorCodes.SEB_NOT_CONFIGURED,
        { hasKeys, hasFile },
      );
    }
  }

  async remove(user: CurrentUser, examId: string) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const attempts = await this.dataSource
      .getRepository(ExamAttempt)
      .count({ where: { examId: exam.id, deletedAt: IsNull() } });
    if (exam.examStatus !== OnlineExamStatus.DRAFT || attempts) {
      throw new AppConflictException(
        'Only drafts without attempts can be deleted; archive it instead',
        AppErrorCodes.ONLINE_EXAM_LOCKED,
      );
    }
    await this.dataSource.getRepository(OnlineExam).softDelete({ id: exam.id });
    return { deleted: true };
  }

  async listAttempts(user: CurrentUser, examId: string) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    await this.attempts.finalizeExpiredAttempts(exam.id);

    const attempts = await this.dataSource.getRepository(ExamAttempt).find({
      where: { examId: exam.id, deletedAt: IsNull() },
      relations: { student: true },
      order: { startedAt: 'DESC' },
    });
    const eventCounts = await this.countFlaggedEvents(
      attempts.map((a) => a.id),
    );

    return {
      exam: this.toExamSummary(exam),
      attempts: attempts.map((a) => ({
        ...this.toAttemptSummary(a),
        flaggedEvents: eventCounts.get(a.id) ?? 0,
      })),
    };
  }

  async getAttemptDetail(user: CurrentUser, examId: string, attemptId: string) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const attempt = await this.getAttemptOrThrow(exam.id, attemptId);
    const [questions, answers, events] = await Promise.all([
      this.attempts.loadQuestions(this.dataSource.manager, exam.id),
      this.dataSource
        .getRepository(ExamAttemptAnswer)
        .find({ where: { attemptId: attempt.id } }),
      this.dataSource.getRepository(ExamAttemptEvent).find({
        where: { attemptId: attempt.id },
        order: { createdAt: 'ASC' },
        take: 500,
      }),
    ]);
    const byQuestion = new Map(answers.map((a) => [a.questionId, a]));

    return {
      exam: this.toExamSummary(exam),
      attempt: this.toAttemptSummary(attempt),
      questions: questions.map((q) => {
        const a = byQuestion.get(q.id);
        return {
          id: q.id,
          position: q.position,
          type: q.type,
          prompt: q.prompt,
          options: q.options,
          correctOptionIds: q.answerKey.correctOptionIds ?? [],
          acceptedAnswers: q.answerKey.acceptedAnswers ?? [],
          points: Number(q.points),
          answer: a?.answer ?? null,
          savedAt: a?.savedAt ?? null,
          isCorrect: a?.isCorrect ?? null,
          awardedPoints:
            a?.awardedPoints != null ? Number(a.awardedPoints) : a ? null : 0,
          needsManualGrading: !!a && a.awardedPoints == null,
          feedback: a?.feedback ?? null,
        };
      }),
      events: events.map((e) => ({
        id: e.id,
        type: e.type,
        details: e.details ?? null,
        ipAddress: e.ipAddress ?? null,
        createdAt: e.createdAt,
      })),
    };
  }

  async gradeAttempt(
    user: CurrentUser,
    examId: string,
    attemptId: string,
    dto: GradeAttemptDto,
  ) {
    const exam = await this.getExamForStaffOrThrow(user, examId);
    const attempt = await this.getAttemptOrThrow(exam.id, attemptId);
    if (
      attempt.attemptStatus !== ExamAttemptStatus.SUBMITTED &&
      attempt.attemptStatus !== ExamAttemptStatus.AUTO_SUBMITTED
    ) {
      throw new AppConflictException(
        'Only submitted attempts can be graded',
        AppErrorCodes.ATTEMPT_NOT_IN_PROGRESS,
      );
    }

    const questions = await this.attempts.loadQuestions(
      this.dataSource.manager,
      exam.id,
    );
    const byId = new Map(questions.map((q) => [q.id, q]));
    for (const grade of dto.grades) {
      const q = byId.get(grade.questionId);
      if (!q)
        throw new BadRequestException('Question is not part of this exam');
      if (grade.awardedPoints > Number(q.points)) {
        throw new AppBadRequestException(
          `At most ${Number(q.points)} points can be awarded for question ${q.position}`,
          AppErrorCodes.VALIDATION_ERROR,
          { questionId: q.id },
        );
      }
    }

    await this.dataSource.transaction(async (manager) => {
      const locked = await manager.getRepository(ExamAttempt).findOne({
        where: { id: attempt.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) throw new NotFoundException('Attempt not found');

      const answersRepo = manager.getRepository(ExamAttemptAnswer);
      const now = new Date();
      for (const grade of dto.grades) {
        const q = byId.get(grade.questionId)!;
        const existing = await answersRepo.findOne({
          where: { attemptId: attempt.id, questionId: q.id },
        });
        const row =
          existing ??
          answersRepo.create({
            attemptId: attempt.id,
            questionId: q.id,
            answer: {},
            savedAt: now,
            status: RecordStatus.ACTIVE,
          });
        row.awardedPoints = grade.awardedPoints.toFixed(2);
        row.isCorrect = grade.awardedPoints >= Number(q.points);
        row.gradedById = user.userId;
        row.gradedAt = now;
        if (grade.feedback !== undefined) {
          row.feedback = grade.feedback.trim() || null;
        }
        await answersRepo.save(row);
      }

      const answers = await answersRepo.find({
        where: { attemptId: attempt.id },
      });
      const score = answers.reduce(
        (sum, a) =>
          sum + (a.awardedPoints != null ? Number(a.awardedPoints) : 0),
        0,
      );
      const pending = answers.some((a) => a.awardedPoints == null);
      locked.score = roundPoints(score).toFixed(2);
      locked.gradingStatus = pending
        ? AttemptGradingStatus.NEEDS_MANUAL
        : AttemptGradingStatus.GRADED;
      locked.updatedById = user.userId;
      await manager.getRepository(ExamAttempt).save(locked);
      await this.attempts.logEvent(
        attempt.id,
        ExamAttemptEventType.MANUALLY_GRADED,
        {
          actorUserId: user.userId,
          details: {
            questions: dto.grades.length,
            score: Number(locked.score),
          },
        },
        manager,
      );
    });

    return this.getAttemptDetail(user, exam.id, attempt.id);
  }

  // ---------------------------------------------------------------- helpers

  private canManageAll(user: CurrentUser) {
    return !!user.permissions?.includes(PermissionKeys.MANAGE_ONLINE_EXAMS);
  }

  async getExamForStaffOrThrow(user: CurrentUser, examId: string) {
    const exam = await this.dataSource.getRepository(OnlineExam).findOne({
      where: { id: examId, schoolId: user.schoolId, deletedAt: IsNull() },
      relations: {
        subject: true,
        academicYear: true,
        academicTerm: true,
        createdByUser: true,
        sections: { section: { classLevel: true, stream: true } },
      },
    });
    if (!exam) throw new NotFoundException('Online exam not found');
    if (!this.canManageAll(user) && exam.createdByUserId !== user.userId) {
      throw new ForbiddenException('You can only manage exams you created');
    }
    return exam;
  }

  private async getAttemptOrThrow(examId: string, attemptId: string) {
    const attempt = await this.dataSource.getRepository(ExamAttempt).findOne({
      where: { id: attemptId, examId, deletedAt: IsNull() },
      relations: { student: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    return attempt;
  }

  private assertWindow(opensAt: Date, closesAt: Date) {
    if (Number.isNaN(opensAt.getTime()) || Number.isNaN(closesAt.getTime())) {
      throw new BadRequestException('Invalid opening or closing time');
    }
    if (closesAt.getTime() - opensAt.getTime() < 60_000) {
      throw new AppBadRequestException(
        'The exam must close at least one minute after it opens',
        AppErrorCodes.VALIDATION_ERROR,
      );
    }
  }

  /**
   * Subject, year, term and sections must belong to the school. Teachers
   * without manage_online_exams may only target sections they teach the
   * subject in.
   */
  private async assertCanTarget(
    user: CurrentUser,
    input: {
      subjectId: string;
      academicYearId: string;
      academicTermId: string | null;
      sectionIds: string[];
    },
  ) {
    const { schoolId } = user;
    const [subject, year, term, sections] = await Promise.all([
      this.dataSource
        .getRepository(Subject)
        .findOne({ where: { id: input.subjectId, schoolId } }),
      this.dataSource
        .getRepository(AcademicYear)
        .findOne({ where: { id: input.academicYearId, schoolId } }),
      input.academicTermId
        ? this.dataSource.getRepository(AcademicTerm).findOne({
            where: {
              id: input.academicTermId,
              schoolId,
              academicYearId: input.academicYearId,
            },
          })
        : Promise.resolve(null),
      this.dataSource.getRepository(Section).find({
        where: { id: In(input.sectionIds), schoolId, deletedAt: IsNull() },
        select: ['id'],
      }),
    ]);
    if (!subject)
      throw new BadRequestException('Subject not found in this school');
    if (!year) {
      throw new BadRequestException('Academic year not found in this school');
    }
    if (input.academicTermId && !term) {
      throw new BadRequestException('Academic term not found for this year');
    }
    if (sections.length !== input.sectionIds.length) {
      throw new BadRequestException('One or more sections were not found');
    }

    if (this.canManageAll(user)) return;

    const assignments = await this.dataSource
      .getRepository(TeacherAssignment)
      .find({
        where: {
          teacher: { id: user.userId, schoolId },
          subject: { id: input.subjectId },
          section: { id: In(input.sectionIds) },
          academicYear: { id: input.academicYearId },
          deletedAt: IsNull(),
        },
        relations: { section: true },
      });
    const taught = new Set(assignments.map((a) => a.section.id));
    const missing = input.sectionIds.filter((id) => !taught.has(id));
    if (missing.length) {
      throw new AppBadRequestException(
        'You can only create exams for sections where you teach this subject',
        AppErrorCodes.OUT_OF_SCOPE,
        { sectionIds: missing },
      );
    }
  }

  private async countAttempts(examIds: string[]) {
    if (!examIds.length) return new Map<string, number>();
    const rows = await this.dataSource
      .getRepository(ExamAttempt)
      .createQueryBuilder('a')
      .select('a.examId', 'examId')
      .addSelect('COUNT(*)::int', 'count')
      .where('a.examId IN (:...examIds)', { examIds })
      .andWhere('a.deletedAt IS NULL')
      .groupBy('a.examId')
      .getRawMany<{ examId: string; count: number }>();
    return new Map(rows.map((r) => [r.examId, Number(r.count)]));
  }

  /** Client-reported focus/fullscreen events, shown as a warning count. */
  private async countFlaggedEvents(attemptIds: string[]) {
    if (!attemptIds.length) return new Map<string, number>();
    const rows = await this.dataSource
      .getRepository(ExamAttemptEvent)
      .createQueryBuilder('e')
      .select('e.attemptId', 'attemptId')
      .addSelect('COUNT(*)::int', 'count')
      .where('e.attemptId IN (:...attemptIds)', { attemptIds })
      .andWhere('e.type IN (:...types)', {
        types: [
          ExamAttemptEventType.FOCUS_LOST,
          ExamAttemptEventType.FULLSCREEN_EXIT,
          ExamAttemptEventType.COPY_PASTE_BLOCKED,
          ExamAttemptEventType.LATE_ANSWER_REJECTED,
        ],
      })
      .groupBy('e.attemptId')
      .getRawMany<{ attemptId: string; count: number }>();
    return new Map(rows.map((r) => [r.attemptId, Number(r.count)]));
  }

  private toExamSummary(exam: OnlineExam) {
    return {
      id: exam.id,
      title: exam.title,
      instructions: exam.instructions ?? null,
      status: exam.examStatus,
      subject: exam.subject
        ? { id: exam.subject.id, name: exam.subject.name }
        : { id: exam.subjectId, name: null },
      academicYear: exam.academicYear
        ? { id: exam.academicYear.id, name: exam.academicYear.name }
        : { id: exam.academicYearId, name: null },
      academicTerm: exam.academicTerm
        ? { id: exam.academicTerm.id, name: exam.academicTerm.name }
        : null,
      opensAt: exam.opensAt,
      closesAt: exam.closesAt,
      durationMinutes: exam.durationMinutes,
      maxAttempts: exam.maxAttempts,
      shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions,
      resultsVisibility: exam.resultsVisibility,
      totalPoints: Number(exam.totalPoints),
      publishedAt: exam.publishedAt ?? null,
      sebRequired: exam.sebRequired ?? false,
      createdBy: exam.createdByUser
        ? {
            id: exam.createdByUser.id,
            firstName: exam.createdByUser.firstName,
            lastName: exam.createdByUser.lastName,
          }
        : { id: exam.createdByUserId },
      sections: (exam.sections ?? [])
        .filter((s) => !s.deletedAt)
        .map((s) => ({
          id: s.sectionId,
          name: s.section?.name ?? null,
          classLevel: s.section?.classLevel?.name ?? null,
          stream: s.section?.stream?.name ?? null,
        })),
    };
  }

  private toAttemptSummary(a: ExamAttempt) {
    return {
      id: a.id,
      attemptNumber: a.attemptNumber,
      status: a.attemptStatus,
      gradingStatus: a.gradingStatus,
      startedInSeb: a.startedInSeb ?? false,
      startedAt: a.startedAt,
      deadlineAt: a.deadlineAt,
      submittedAt: a.submittedAt ?? null,
      score: a.score != null ? Number(a.score) : null,
      maxScore: Number(a.maxScore),
      ipAddress: a.ipAddress ?? null,
      student: a.student
        ? {
            id: a.student.id,
            firstName: a.student.firstName,
            lastName: a.student.lastName,
            admissionNumber: a.student.admissionNumber,
          }
        : { id: a.studentId },
    };
  }
}
