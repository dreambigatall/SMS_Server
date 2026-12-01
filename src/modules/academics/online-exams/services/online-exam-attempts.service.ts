import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomInt } from 'crypto';
import { DataSource, EntityManager, In, IsNull, LessThan } from 'typeorm';
import { RecordStatus } from '../../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
} from '../../../../common/errors/app-exceptions';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { StudentProfile } from '../../../users/entities/student-profile.entity';
import {
  AttemptAnswerValue,
  ExamAttemptAnswer,
} from '../../entities/exam-attempt-answer.entity';
import { ExamAttemptEvent } from '../../entities/exam-attempt-event.entity';
import { ExamAttempt } from '../../entities/exam-attempt.entity';
import { OnlineExamQuestion } from '../../entities/online-exam-question.entity';
import { OnlineExamSection } from '../../entities/online-exam-section.entity';
import { OnlineExam } from '../../entities/online-exam.entity';
import { SectionEnrollment } from '../../entities/section-enrollment.entity';
import { OnlineExamSebConfig } from '../../entities/online-exam-seb-config.entity';
import { OnlineExamAccommodation } from '../../entities/online-exam-accommodation.entity';
import { SebRequestContext } from '../seb/seb-verification';
import { SebService } from '../seb/seb.service';
import { AttemptEventDto, SaveAnswerDto } from '../dto/online-exam.dto';
import {
  AttemptGradingStatus,
  CLIENT_REPORTABLE_EVENTS,
  ExamAttemptEventType,
  ExamAttemptStatus,
  OnlineExamStatus,
  OnlineQuestionType,
  ResultsVisibility,
} from '../enums/online-exam.enums';
import {
  gradeAnswer,
  roundPoints,
  seededShuffle,
  validateAnswerShape,
} from './online-exam-grading';

export type RequestMeta = {
  ip?: string | null;
  userAgent?: string | null;
  /** Safe Exam Browser proof carried by the request (Phase 3). */
  seb?: SebRequestContext;
};

type StudentContext = {
  studentId: string;
  /** sectionId -> academicYearId of the student's active enrollments */
  sectionYears: Map<string, string>;
};

const FINISHED_STATUSES = [
  ExamAttemptStatus.SUBMITTED,
  ExamAttemptStatus.AUTO_SUBMITTED,
];

@Injectable()
export class OnlineExamAttemptsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  /** Network slack for answers sent right at the deadline. */
  static readonly ANSWER_GRACE_MS = 30_000;
  static readonly MAX_CLIENT_EVENTS_PER_ATTEMPT = 500;
  static readonly SWEEP_INTERVAL_MS = 60_000;

  private readonly logger = new Logger(OnlineExamAttemptsService.name);
  private sweepTimer?: NodeJS.Timeout;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly seb: SebService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    // Auto-submits attempts whose time ran out while the student was away.
    this.sweepTimer = setInterval(() => {
      this.finalizeExpiredAttempts().catch((err: unknown) =>
        this.logger.error('Auto-submit sweep failed', err as Error),
      );
    }, OnlineExamAttemptsService.SWEEP_INTERVAL_MS);
    this.sweepTimer.unref();
  }

  onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  // ---------------------------------------------------------------- student

  async listForStudent(user: CurrentUser) {
    const ctx = await this.getStudentContext(user);
    const sectionIds = [...ctx.sectionYears.keys()];
    if (!sectionIds.length) return [];

    const links = await this.dataSource.getRepository(OnlineExamSection).find({
      where: {
        sectionId: In(sectionIds),
        deletedAt: IsNull(),
        exam: {
          schoolId: user.schoolId,
          deletedAt: IsNull(),
          examStatus: In([OnlineExamStatus.PUBLISHED, OnlineExamStatus.CLOSED]),
        },
      },
      relations: { exam: { subject: true } },
    });

    const exams = new Map<string, OnlineExam>();
    for (const link of links) {
      if (ctx.sectionYears.get(link.sectionId) === link.exam.academicYearId) {
        exams.set(link.exam.id, link.exam);
      }
    }
    if (!exams.size) return [];

    const examIds = [...exams.keys()];
    const [attempts, questionCounts] = await Promise.all([
      this.dataSource.getRepository(ExamAttempt).find({
        where: {
          examId: In(examIds),
          studentId: ctx.studentId,
          deletedAt: IsNull(),
        },
        order: { attemptNumber: 'DESC' },
      }),
      this.countQuestions(examIds),
    ]);

    const now = new Date();
    return [...exams.values()]
      .sort((a, b) => a.opensAt.getTime() - b.opensAt.getTime())
      .map((exam) => {
        const mine = attempts.filter((a) => a.examId === exam.id);
        const inProgress = mine.find(
          (a) => a.attemptStatus === ExamAttemptStatus.IN_PROGRESS,
        );
        const latest = mine[0];
        const availability = this.availability(exam, now);
        const showScore = this.resultsVisible(exam, now);
        return {
          id: exam.id,
          title: exam.title,
          instructions: exam.instructions ?? null,
          subject: exam.subject
            ? { id: exam.subject.id, name: exam.subject.name }
            : null,
          opensAt: exam.opensAt,
          closesAt: exam.closesAt,
          durationMinutes: exam.durationMinutes,
          maxAttempts: exam.maxAttempts,
          totalPoints: Number(exam.totalPoints),
          questionCount: questionCounts.get(exam.id) ?? 0,
          sebRequired: exam.sebRequired ?? false,
          availability,
          attemptsUsed: mine.length,
          inProgressAttemptId: inProgress?.id ?? null,
          canStart:
            availability === 'OPEN' &&
            (!!inProgress || mine.length < exam.maxAttempts),
          lastAttempt: latest
            ? {
                id: latest.id,
                status: latest.attemptStatus,
                submittedAt: latest.submittedAt ?? null,
                score:
                  showScore && latest.score != null
                    ? Number(latest.score)
                    : null,
                maxScore: Number(latest.maxScore),
                gradingStatus: latest.gradingStatus,
              }
            : null,
        };
      });
  }

  /** Starts a new attempt, or resumes the one already in progress. */
  async startAttempt(user: CurrentUser, examId: string, meta: RequestMeta) {
    const ctx = await this.getStudentContext(user);
    const exam = await this.dataSource.getRepository(OnlineExam).findOne({
      where: { id: examId, schoolId: user.schoolId, deletedAt: IsNull() },
      relations: { sections: true },
    });
    if (!exam || !this.isAssignedTo(exam, ctx)) {
      throw new AppForbiddenException(
        'This exam is not assigned to your class',
        AppErrorCodes.ONLINE_EXAM_NOT_ASSIGNED,
      );
    }

    const now = new Date();
    if (this.availability(exam, now) !== 'OPEN') {
      throw new AppBadRequestException(
        'This exam is not open right now',
        AppErrorCodes.ONLINE_EXAM_NOT_OPEN,
        { opensAt: exam.opensAt, closesAt: exam.closesAt },
      );
    }
    const sebCheck = this.seb.assertAllowed(exam, meta.seb);
    const passFor = (a: ExamAttempt) =>
      sebCheck?.ok
        ? this.seb.createAttemptToken(
            { id: a.id, userId: a.userId },
            meta.userAgent,
          )
        : undefined;

    const attemptsRepo = this.dataSource.getRepository(ExamAttempt);
    const existing = await attemptsRepo.findOne({
      where: {
        examId,
        studentId: ctx.studentId,
        attemptStatus: ExamAttemptStatus.IN_PROGRESS,
        deletedAt: IsNull(),
      },
    });
    if (existing) {
      if (!this.isPastGrace(existing, now)) {
        await this.logEvent(existing.id, ExamAttemptEventType.RESUMED, {
          ip: meta.ip,
        });
        return this.buildAttemptView(existing, exam, passFor(existing));
      }
      await this.finalizeAttempt(existing.id, ExamAttemptStatus.AUTO_SUBMITTED);
    }

    const used = await attemptsRepo.count({
      where: { examId, studentId: ctx.studentId, deletedAt: IsNull() },
    });
    if (used >= exam.maxAttempts) {
      throw new AppBadRequestException(
        'You have used all attempts for this exam',
        AppErrorCodes.ATTEMPTS_EXHAUSTED,
        { maxAttempts: exam.maxAttempts },
      );
    }

    // Extra time (accommodation) extends both the time limit and, for this
    // student, the closing time, so a late start doesn't eat it.
    const accommodation = await this.dataSource
      .getRepository(OnlineExamAccommodation)
      .findOne({ where: { examId, studentId: ctx.studentId } });
    const extraMs = (accommodation?.extraMinutes ?? 0) * 60_000;
    const deadlineAt = new Date(
      Math.min(
        now.getTime() + exam.durationMinutes * 60_000 + extraMs,
        exam.closesAt.getTime() + extraMs,
      ),
    );

    let attempt: ExamAttempt;
    try {
      attempt = await attemptsRepo.save(
        attemptsRepo.create({
          schoolId: user.schoolId,
          examId,
          studentId: ctx.studentId,
          userId: user.userId,
          attemptNumber: used + 1,
          attemptStatus: ExamAttemptStatus.IN_PROGRESS,
          startedAt: now,
          deadlineAt,
          shuffleSeed: randomInt(1, 2 ** 31 - 1),
          maxScore: exam.totalPoints,
          gradingStatus: AttemptGradingStatus.PENDING,
          ipAddress: meta.ip?.slice(0, 64) ?? null,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
          startedInSeb: !!sebCheck?.ok,
          status: RecordStatus.ACTIVE,
          createdById: user.userId,
        }),
      );
    } catch (err: unknown) {
      // Two tabs pressed "Start" at once: the unique index let one win.
      if (this.isUniqueViolation(err)) {
        const winner = await attemptsRepo.findOne({
          where: {
            examId,
            studentId: ctx.studentId,
            attemptStatus: ExamAttemptStatus.IN_PROGRESS,
            deletedAt: IsNull(),
          },
        });
        if (winner) {
          return this.buildAttemptView(winner, exam, passFor(winner));
        }
      }
      throw err;
    }

    await this.logEvent(attempt.id, ExamAttemptEventType.STARTED, {
      ip: meta.ip,
    });
    return this.buildAttemptView(attempt, exam, passFor(attempt));
  }

  async getAttempt(
    user: CurrentUser,
    attemptId: string,
    meta: RequestMeta = {},
  ) {
    let attempt = await this.getOwnAttemptOrThrow(user, attemptId);
    let sebPass: string | undefined;
    if (attempt.attemptStatus === ExamAttemptStatus.IN_PROGRESS) {
      sebPass = await this.assertSebForAttempt(attempt, meta);
    }
    if (
      attempt.attemptStatus === ExamAttemptStatus.IN_PROGRESS &&
      this.isPastGrace(attempt, new Date())
    ) {
      attempt =
        (await this.finalizeAttempt(
          attempt.id,
          ExamAttemptStatus.AUTO_SUBMITTED,
        )) ?? attempt;
    }
    return this.buildAttemptView(attempt, attempt.exam, sebPass);
  }

  /** Lightweight poll: deadline (may be extended by a teacher) and status. */
  async getAttemptStatus(
    user: CurrentUser,
    attemptId: string,
    meta: RequestMeta = {},
  ) {
    let attempt = await this.getOwnAttemptOrThrow(user, attemptId);
    if (attempt.attemptStatus === ExamAttemptStatus.IN_PROGRESS) {
      await this.assertSebForAttempt(attempt, meta);
      if (this.isPastGrace(attempt, new Date())) {
        attempt =
          (await this.finalizeAttempt(
            attempt.id,
            ExamAttemptStatus.AUTO_SUBMITTED,
          )) ?? attempt;
      }
    }
    return {
      attemptId: attempt.id,
      status: attempt.attemptStatus,
      deadlineAt: attempt.deadlineAt,
      serverTime: new Date(),
    };
  }

  async saveAnswer(
    user: CurrentUser,
    attemptId: string,
    questionId: string,
    dto: SaveAnswerDto,
    meta: RequestMeta,
  ) {
    const owned = await this.getOwnAttemptOrThrow(user, attemptId);
    const now = new Date();
    if (owned.attemptStatus === ExamAttemptStatus.IN_PROGRESS) {
      await this.assertSebForAttempt(owned, meta);
    }

    if (
      owned.attemptStatus === ExamAttemptStatus.IN_PROGRESS &&
      this.isPastGrace(owned, now)
    ) {
      await this.logEvent(owned.id, ExamAttemptEventType.LATE_ANSWER_REJECTED, {
        ip: meta.ip,
        details: { questionId },
      });
      await this.finalizeAttempt(owned.id, ExamAttemptStatus.AUTO_SUBMITTED);
      throw new AppConflictException(
        'Time is up. Your exam was submitted automatically.',
        AppErrorCodes.ATTEMPT_DEADLINE_PASSED,
      );
    }

    const question = await this.dataSource
      .getRepository(OnlineExamQuestion)
      .findOne({
        where: { id: questionId, examId: owned.examId, deletedAt: IsNull() },
      });
    if (!question) throw new NotFoundException('Question not found');

    const clean = this.sanitizeAnswer(question.type, dto.answer);
    const shapeError = validateAnswerShape(question, clean);
    if (shapeError) {
      throw new AppBadRequestException(
        shapeError,
        AppErrorCodes.INVALID_ANSWER,
      );
    }

    // Shared lock: blocks while a submit/auto-submit is grading this attempt,
    // so an answer can't slip in after grading.
    return this.dataSource.transaction(async (manager) => {
      const attempt = await manager.getRepository(ExamAttempt).findOne({
        where: { id: owned.id },
        lock: { mode: 'pessimistic_read' },
      });
      if (attempt?.attemptStatus !== ExamAttemptStatus.IN_PROGRESS) {
        throw new AppConflictException(
          'This attempt is no longer in progress',
          AppErrorCodes.ATTEMPT_NOT_IN_PROGRESS,
        );
      }
      await manager.getRepository(ExamAttemptAnswer).upsert(
        {
          attemptId: attempt.id,
          questionId: question.id,
          answer: clean,
          savedAt: now,
          status: RecordStatus.ACTIVE,
        },
        ['attemptId', 'questionId'],
      );
      return { questionId: question.id, savedAt: now };
    });
  }

  async submit(user: CurrentUser, attemptId: string, meta: RequestMeta = {}) {
    const attempt = await this.getOwnAttemptOrThrow(user, attemptId);
    if (attempt.attemptStatus === ExamAttemptStatus.IN_PROGRESS) {
      await this.assertSebForAttempt(attempt, meta);
      await this.finalizeAttempt(attempt.id, ExamAttemptStatus.SUBMITTED);
    }
    return this.getResult(user, attemptId);
  }

  async recordEvent(
    user: CurrentUser,
    attemptId: string,
    dto: AttemptEventDto,
    meta: RequestMeta,
  ) {
    const attempt = await this.getOwnAttemptOrThrow(user, attemptId);
    if (attempt.attemptStatus !== ExamAttemptStatus.IN_PROGRESS) {
      return { recorded: false };
    }
    await this.assertSebForAttempt(attempt, meta);
    const count = await this.dataSource.getRepository(ExamAttemptEvent).count({
      where: {
        attemptId,
        type: In(CLIENT_REPORTABLE_EVENTS as unknown as string[]),
      },
    });
    if (count >= OnlineExamAttemptsService.MAX_CLIENT_EVENTS_PER_ATTEMPT) {
      return { recorded: false };
    }
    await this.logEvent(attemptId, dto.type, {
      ip: meta.ip,
      details: this.sanitizeDetails(dto.details),
    });
    return { recorded: true };
  }

  async getResult(user: CurrentUser, attemptId: string) {
    const attempt = await this.getOwnAttemptOrThrow(user, attemptId);
    if (attempt.attemptStatus === ExamAttemptStatus.IN_PROGRESS) {
      throw new AppConflictException(
        'Submit the exam to see your result',
        AppErrorCodes.ATTEMPT_NOT_IN_PROGRESS,
      );
    }

    const exam = attempt.exam;
    const now = new Date();
    const visible = this.resultsVisible(exam, now);
    const base = {
      attemptId: attempt.id,
      exam: { id: exam.id, title: exam.title },
      status: attempt.attemptStatus,
      submittedAt: attempt.submittedAt ?? null,
      gradingStatus: attempt.gradingStatus,
      resultsVisible: visible,
      resultsVisibility: exam.resultsVisibility,
    };
    if (!visible) return base;

    const showKey = this.isExamClosed(exam, now);
    const [questions, answers] = await Promise.all([
      this.loadQuestions(this.dataSource.manager, exam.id),
      this.dataSource
        .getRepository(ExamAttemptAnswer)
        .find({ where: { attemptId: attempt.id } }),
    ]);
    const byQuestion = new Map(answers.map((a) => [a.questionId, a]));

    return {
      ...base,
      score: attempt.score != null ? Number(attempt.score) : null,
      maxScore: Number(attempt.maxScore),
      answerKeyVisible: showKey,
      questions: questions.map((q, index) => {
        const a = byQuestion.get(q.id);
        return {
          id: q.id,
          number: index + 1,
          type: q.type,
          prompt: q.prompt,
          options: q.options,
          points: Number(q.points),
          answer: a?.answer ?? null,
          awardedPoints: a?.awardedPoints != null ? Number(a.awardedPoints) : 0,
          isCorrect: a?.isCorrect ?? (a ? null : false),
          feedback: a?.feedback ?? null,
          ...(showKey
            ? {
                correctOptionIds: q.answerKey.correctOptionIds ?? [],
                acceptedAnswers: q.answerKey.acceptedAnswers ?? [],
                explanation: q.explanation ?? null,
              }
            : {}),
        };
      }),
    };
  }

  // ------------------------------------------------------- Safe Exam Browser

  /**
   * Issues a short-lived sebs:// link that makes SEB download this exam's
   * .seb file. The file itself needs no login, so the link is signed.
   */
  async createSebLaunch(user: CurrentUser, examId: string, apiBaseUrl: string) {
    const ctx = await this.getStudentContext(user);
    const exam = await this.dataSource.getRepository(OnlineExam).findOne({
      where: { id: examId, schoolId: user.schoolId, deletedAt: IsNull() },
      relations: { sections: true },
    });
    if (!exam || !this.isAssignedTo(exam, ctx)) {
      throw new AppForbiddenException(
        'This exam is not assigned to your class',
        AppErrorCodes.ONLINE_EXAM_NOT_ASSIGNED,
      );
    }
    const hasFile = await this.dataSource
      .getRepository(OnlineExamSebConfig)
      .exists({ where: { examId: exam.id } });
    if (!exam.sebRequired || !hasFile) {
      throw new AppBadRequestException(
        'This exam has no Safe Exam Browser configuration',
        AppErrorCodes.SEB_NOT_CONFIGURED,
      );
    }
    const { token, expiresAt } = this.seb.createLinkToken({
      examId: exam.id,
      schoolId: user.schoolId,
      userId: user.userId,
    });
    const base = (this.seb.publicApiUrl ?? apiBaseUrl).replace(/\/+$/, '');
    const downloadUrl = `${base}/api/seb/config/${token}.seb`;
    return {
      sebUrl: this.seb.toSebScheme(downloadUrl),
      downloadUrl,
      expiresAt,
    };
  }

  /** Resolves a signed link to the stored .seb file. */
  async getSebConfigFile(fileToken: string) {
    const token = fileToken.replace(/\.seb$/i, '');
    const payload = this.seb.verifyLinkToken(token);
    const file = await this.dataSource
      .getRepository(OnlineExamSebConfig)
      .createQueryBuilder('f')
      .addSelect('f.content')
      .innerJoin('f.exam', 'exam')
      .where('f.examId = :examId', { examId: payload.examId })
      .andWhere('exam.schoolId = :schoolId', { schoolId: payload.schoolId })
      .andWhere('exam.deletedAt IS NULL')
      .getOne();
    if (!file) throw new NotFoundException('Configuration not found');
    return { fileName: file.fileName, content: file.content };
  }

  /**
   * Enforces Safe Exam Browser for an attempt. A valid per-attempt pass is
   * enough; otherwise the request's key hashes must match, and then a fresh
   * pass is returned so the client can keep using it.
   */
  private async assertSebForAttempt(
    attempt: ExamAttempt,
    meta: RequestMeta,
  ): Promise<string | undefined> {
    if (!attempt.exam.sebRequired) return undefined;
    if (
      this.seb.verifyAttemptToken(
        meta.seb?.attemptToken,
        { id: attempt.id, userId: attempt.userId },
        meta.userAgent,
      )
    ) {
      return undefined;
    }
    try {
      this.seb.assertAllowed(attempt.exam, meta.seb);
      return this.seb.createAttemptToken(
        { id: attempt.id, userId: attempt.userId },
        meta.userAgent,
      );
    } catch (err) {
      await this.logEvent(attempt.id, ExamAttemptEventType.SEB_CHECK_FAILED, {
        ip: meta.ip,
        details: {
          reason:
            (err as { response?: { details?: { reason?: string } } }).response
              ?.details?.reason ?? 'UNKNOWN',
          userAgent: meta.seb?.userAgent?.slice(0, 200) ?? null,
        },
      });
      throw err;
    }
  }

  // ----------------------------------------------------------------- shared

  /**
   * Grades and closes an attempt. Idempotent: an attempt that's already
   * finished is returned unchanged.
   */
  async finalizeAttempt(
    attemptId: string,
    status: ExamAttemptStatus.SUBMITTED | ExamAttemptStatus.AUTO_SUBMITTED,
  ): Promise<ExamAttempt | null> {
    const result = await this.dataSource.transaction(async (manager) => {
      const attempt = await manager.getRepository(ExamAttempt).findOne({
        where: { id: attemptId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!attempt || attempt.attemptStatus !== ExamAttemptStatus.IN_PROGRESS) {
        return { attempt, finalized: false };
      }

      const questions = await this.loadQuestions(manager, attempt.examId);
      const answersRepo = manager.getRepository(ExamAttemptAnswer);
      const answers = await answersRepo.find({ where: { attemptId } });
      const byQuestion = new Map(answers.map((a) => [a.questionId, a]));

      let score = 0;
      let needsManual = false;
      const graded: ExamAttemptAnswer[] = [];
      for (const q of questions) {
        const row = byQuestion.get(q.id);
        if (!row) continue; // unanswered = 0 points
        const { isCorrect, awardedPoints } = gradeAnswer(
          {
            type: q.type,
            points: Number(q.points),
            options: q.options,
            answerKey: q.answerKey,
          },
          row.answer,
        );
        row.isCorrect = isCorrect;
        row.awardedPoints =
          awardedPoints === null ? null : awardedPoints.toFixed(2);
        if (awardedPoints === null) needsManual = true;
        else score += awardedPoints;
        graded.push(row);
      }
      if (graded.length) await answersRepo.save(graded);

      const now = new Date();
      attempt.attemptStatus = status;
      attempt.submittedAt =
        status === ExamAttemptStatus.AUTO_SUBMITTED && attempt.deadlineAt < now
          ? attempt.deadlineAt
          : now;
      attempt.score = roundPoints(score).toFixed(2);
      attempt.gradingStatus = needsManual
        ? AttemptGradingStatus.NEEDS_MANUAL
        : AttemptGradingStatus.GRADED;
      await manager.getRepository(ExamAttempt).save(attempt);
      await manager.getRepository(ExamAttemptEvent).insert({
        attemptId,
        type:
          status === ExamAttemptStatus.SUBMITTED
            ? ExamAttemptEventType.SUBMITTED
            : ExamAttemptEventType.AUTO_SUBMITTED,
        details: { score: Number(attempt.score), needsManual },
      });
      return { attempt, finalized: true };
    });
    return result.attempt;
  }

  /** Auto-submits attempts whose deadline (plus grace) has passed. */
  async finalizeExpiredAttempts(examId?: string, limit = 200) {
    const cutoff = new Date(
      Date.now() - OnlineExamAttemptsService.ANSWER_GRACE_MS,
    );
    const expired = await this.dataSource.getRepository(ExamAttempt).find({
      where: {
        attemptStatus: ExamAttemptStatus.IN_PROGRESS,
        deadlineAt: LessThan(cutoff),
        deletedAt: IsNull(),
        ...(examId ? { examId } : {}),
      },
      select: ['id'],
      take: limit,
    });
    for (const row of expired) {
      await this.finalizeAttempt(row.id, ExamAttemptStatus.AUTO_SUBMITTED);
    }
    return { finalized: expired.length };
  }

  /** Submits every running attempt of an exam (used when it's closed early). */
  async finalizeAllInProgress(examId: string) {
    const running = await this.dataSource.getRepository(ExamAttempt).find({
      where: {
        examId,
        attemptStatus: ExamAttemptStatus.IN_PROGRESS,
        deletedAt: IsNull(),
      },
      select: ['id'],
    });
    for (const row of running) {
      await this.finalizeAttempt(row.id, ExamAttemptStatus.AUTO_SUBMITTED);
    }
    return { finalized: running.length };
  }

  async logEvent(
    attemptId: string,
    type: ExamAttemptEventType,
    opts: {
      ip?: string | null;
      details?: Record<string, unknown> | null;
      actorUserId?: string | null;
    } = {},
    manager: EntityManager = this.dataSource.manager,
  ) {
    const repo = manager.getRepository(ExamAttemptEvent);
    await repo.save(
      repo.create({
        attemptId,
        type,
        details: opts.details ?? null,
        ipAddress: opts.ip?.slice(0, 64) ?? null,
        actorUserId: opts.actorUserId ?? null,
      }),
    );
  }

  loadQuestions(manager: EntityManager, examId: string) {
    return manager.getRepository(OnlineExamQuestion).find({
      where: { examId, deletedAt: IsNull() },
      order: { position: 'ASC' },
    });
  }

  async countQuestions(examIds: string[]) {
    if (!examIds.length) return new Map<string, number>();
    const rows = await this.dataSource
      .getRepository(OnlineExamQuestion)
      .createQueryBuilder('q')
      .select('q.examId', 'examId')
      .addSelect('COUNT(*)::int', 'count')
      .where('q.examId IN (:...examIds)', { examIds })
      .andWhere('q.deletedAt IS NULL')
      .groupBy('q.examId')
      .getRawMany<{ examId: string; count: number }>();
    return new Map(rows.map((r) => [r.examId, Number(r.count)]));
  }

  availability(exam: OnlineExam, now: Date): 'UPCOMING' | 'OPEN' | 'CLOSED' {
    if (this.isExamClosed(exam, now)) return 'CLOSED';
    if (exam.examStatus !== OnlineExamStatus.PUBLISHED) return 'CLOSED';
    return now < exam.opensAt ? 'UPCOMING' : 'OPEN';
  }

  isExamClosed(exam: OnlineExam, now: Date) {
    return (
      exam.examStatus === OnlineExamStatus.CLOSED ||
      exam.examStatus === OnlineExamStatus.ARCHIVED ||
      now >= exam.closesAt
    );
  }

  resultsVisible(exam: OnlineExam, now: Date) {
    switch (exam.resultsVisibility) {
      case ResultsVisibility.AFTER_SUBMIT:
        return true;
      case ResultsVisibility.AFTER_CLOSE:
        return this.isExamClosed(exam, now);
      default:
        return false;
    }
  }

  // ---------------------------------------------------------------- private

  private async buildAttemptView(
    attempt: ExamAttempt,
    exam: OnlineExam,
    sebSessionToken?: string,
  ) {
    const inProgress = attempt.attemptStatus === ExamAttemptStatus.IN_PROGRESS;
    const base = {
      // Per-attempt SEB pass; the client sends it back as X-SEB-Attempt-Token.
      ...(inProgress && sebSessionToken ? { sebSessionToken } : {}),
      attempt: {
        id: attempt.id,
        attemptNumber: attempt.attemptNumber,
        status: attempt.attemptStatus,
        startedAt: attempt.startedAt,
        deadlineAt: attempt.deadlineAt,
        submittedAt: attempt.submittedAt ?? null,
        serverTime: new Date(),
      },
      exam: {
        id: exam.id,
        title: exam.title,
        instructions: exam.instructions ?? null,
        durationMinutes: exam.durationMinutes,
        totalPoints: Number(exam.totalPoints),
        resultsVisibility: exam.resultsVisibility,
        sebRequired: exam.sebRequired ?? false,
      },
    };
    if (!inProgress) return { ...base, questions: [], answers: {} };

    const [questions, answers] = await Promise.all([
      this.loadQuestions(this.dataSource.manager, exam.id),
      this.dataSource
        .getRepository(ExamAttemptAnswer)
        .find({ where: { attemptId: attempt.id } }),
    ]);

    const ordered = exam.shuffleQuestions
      ? seededShuffle(questions, attempt.shuffleSeed)
      : questions;

    return {
      ...base,
      // Answer keys and explanations are never included here.
      questions: ordered.map((q, index) => ({
        id: q.id,
        number: index + 1,
        type: q.type,
        prompt: q.prompt,
        points: Number(q.points),
        options:
          exam.shuffleOptions && q.type !== OnlineQuestionType.TRUE_FALSE
            ? seededShuffle(q.options, attempt.shuffleSeed + q.position * 7919)
            : q.options,
      })),
      answers: Object.fromEntries(answers.map((a) => [a.questionId, a.answer])),
    };
  }

  private async getStudentContext(user: CurrentUser): Promise<StudentContext> {
    const profile = await this.dataSource
      .getRepository(StudentProfile)
      .findOne({
        where: {
          userId: user.userId,
          schoolId: user.schoolId,
          deletedAt: IsNull(),
        },
      });
    if (!profile) {
      throw new ForbiddenException('Only student accounts can take exams');
    }
    const enrollments = await this.dataSource
      .getRepository(SectionEnrollment)
      .find({
        where: {
          studentId: profile.studentId,
          schoolId: user.schoolId,
          deletedAt: IsNull(),
        },
        select: ['sectionId', 'academicYearId'],
      });
    return {
      studentId: profile.studentId,
      sectionYears: new Map(
        enrollments.map((e) => [e.sectionId, e.academicYearId]),
      ),
    };
  }

  private isAssignedTo(exam: OnlineExam, ctx: StudentContext) {
    return (exam.sections ?? []).some(
      (s) =>
        !s.deletedAt &&
        ctx.sectionYears.get(s.sectionId) === exam.academicYearId,
    );
  }

  private async getOwnAttemptOrThrow(user: CurrentUser, attemptId: string) {
    const attempt = await this.dataSource.getRepository(ExamAttempt).findOne({
      where: {
        id: attemptId,
        userId: user.userId,
        schoolId: user.schoolId,
        deletedAt: IsNull(),
      },
      relations: { exam: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    return attempt;
  }

  private isPastGrace(attempt: ExamAttempt, now: Date) {
    return (
      now.getTime() >
      attempt.deadlineAt.getTime() + OnlineExamAttemptsService.ANSWER_GRACE_MS
    );
  }

  /** Keeps only the field that matters for the question type. */
  private sanitizeAnswer(
    type: OnlineQuestionType,
    raw: SaveAnswerDto['answer'],
  ): AttemptAnswerValue {
    switch (type) {
      case OnlineQuestionType.SINGLE_CHOICE:
      case OnlineQuestionType.TRUE_FALSE:
        return { optionId: raw?.optionId };
      case OnlineQuestionType.MULTIPLE_CHOICE:
        return { optionIds: raw?.optionIds };
      case OnlineQuestionType.SHORT_ANSWER:
        return { text: raw?.text };
      default:
        return {};
    }
  }

  private sanitizeDetails(details?: Record<string, unknown>) {
    if (!details) return null;
    const json = JSON.stringify(details);
    return json.length <= 2000 ? details : { truncated: true };
  }

  private isUniqueViolation(err: unknown) {
    return (
      !!err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: unknown }).code === '23505'
    );
  }
}

export { FINISHED_STATUSES };
