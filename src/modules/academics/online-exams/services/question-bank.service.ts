import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, IsNull } from 'typeorm';
import { RecordStatus } from '../../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import {
  AppBadRequestException,
  AppConflictException,
  AppForbiddenException,
} from '../../../../common/errors/app-exceptions';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../../../roles/permission-keys';
import { ClassLevel } from '../../entities/class-level.entity';
import { QuestionBankItem } from '../../entities/question-bank-item.entity';
import { Subject } from '../../entities/subject.entity';
import { TeacherAssignment } from '../../entities/teacher-assignment.entity';
import {
  CreateBankQuestionDto,
  ImportBankQuestionsDto,
  ImportQuestionsDto,
  QuestionBankQueryDto,
  SaveExamQuestionsToBankDto,
  UpdateBankQuestionDto,
} from '../dto/question-bank.dto';
import { MAX_QUESTIONS_PER_EXAM } from '../dto/online-exam.dto';
import { OnlineExamStatus } from '../enums/online-exam.enums';
import { OnlineExamAttemptsService } from './online-exam-attempts.service';
import { OnlineExamsService } from './online-exams.service';
import {
  PreparedQuestion,
  prepareQuestionInput,
  questionContentHash,
  toQuestionDto,
} from './question-input';
import {
  IMPORT_MAX_FILE_BYTES,
  ImportRow,
  QuestionImportError,
  buildQuestionTemplate,
  parseQuestionWorkbook,
} from './question-import';

export function normalizeTags(tags: string[] | undefined): string[] {
  return [
    ...new Set(
      (tags ?? [])
        .map((t) => t.trim().replace(/\s+/g, ' ').toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 10);
}

/**
 * Reusable questions, shared per subject. Managers see every subject;
 * teachers see the subjects they teach. Only the author (or a manager) can
 * edit or delete an item.
 */
@Injectable()
export class QuestionBankService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly exams: OnlineExamsService,
    private readonly attempts: OnlineExamAttemptsService,
  ) {}

  async list(user: CurrentUser, query: QuestionBankQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const subjectIds = query.subjectId
      ? (await this.assertCanUseSubject(user, query.subjectId),
        [query.subjectId])
      : await this.visibleSubjectIds(user);
    if (subjectIds && !subjectIds.length) {
      return this.page([], 0, page, limit);
    }

    const qb = this.dataSource
      .getRepository(QuestionBankItem)
      .createQueryBuilder('q')
      .leftJoinAndSelect('q.subject', 'subject')
      .leftJoinAndSelect('q.classLevel', 'classLevel')
      .leftJoinAndSelect('q.createdByUser', 'createdBy')
      .where('q.schoolId = :schoolId', { schoolId: user.schoolId })
      .andWhere('q.deletedAt IS NULL');
    if (subjectIds)
      qb.andWhere('q.subjectId IN (:...subjectIds)', { subjectIds });
    if (query.classLevelId) {
      qb.andWhere('q.classLevelId = :classLevelId', {
        classLevelId: query.classLevelId,
      });
    }
    if (query.type) qb.andWhere('q.type = :type', { type: query.type });
    if (query.difficulty) {
      qb.andWhere('q.difficulty = :difficulty', {
        difficulty: query.difficulty,
      });
    }
    if (query.tag) {
      qb.andWhere(':tag = ANY(q.tags)', { tag: normalizeTags([query.tag])[0] });
    }
    if (query.search?.trim()) {
      qb.andWhere('q.prompt ILIKE :search', {
        search: `%${query.search.trim().replace(/[%_]/g, '\\$&')}%`,
      });
    }
    if (query.mine === 'true') {
      qb.andWhere('q.createdByUserId = :me', { me: user.userId });
    }

    const [items, total] = await qb
      .orderBy('q.updatedAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return this.page(
      items.map((item) => this.toView(user, item)),
      total,
      page,
      limit,
    );
  }

  /** Distinct tags in the subjects the user can see, for filters. */
  async tags(user: CurrentUser, subjectId?: string) {
    const subjectIds = subjectId
      ? (await this.assertCanUseSubject(user, subjectId), [subjectId])
      : await this.visibleSubjectIds(user);
    if (subjectIds && !subjectIds.length) return [];
    const qb = this.dataSource
      .getRepository(QuestionBankItem)
      .createQueryBuilder('q')
      .select('DISTINCT unnest(q.tags)', 'tag')
      .where('q.schoolId = :schoolId', { schoolId: user.schoolId })
      .andWhere('q.deletedAt IS NULL');
    if (subjectIds)
      qb.andWhere('q.subjectId IN (:...subjectIds)', { subjectIds });
    const rows = await qb
      .orderBy('tag')
      .limit(200)
      .getRawMany<{ tag: string }>();
    return rows.map((r) => r.tag);
  }

  async create(user: CurrentUser, dto: CreateBankQuestionDto) {
    await this.assertCanUseSubject(user, dto.subjectId);
    if (dto.classLevelId) await this.assertClassLevel(user, dto.classLevelId);
    const prepared = prepareQuestionInput(dto, 0, 'Question');

    const repo = this.dataSource.getRepository(QuestionBankItem);
    const saved = await this.saveUnique(() =>
      repo.save(
        repo.create({
          schoolId: user.schoolId,
          subjectId: dto.subjectId,
          classLevelId: dto.classLevelId ?? null,
          type: prepared.type,
          prompt: prepared.prompt,
          options: prepared.options,
          answerKey: prepared.answerKey,
          points: prepared.points.toFixed(2),
          explanation: prepared.explanation,
          difficulty: dto.difficulty ?? null,
          tags: normalizeTags(dto.tags),
          contentHash: questionContentHash(prepared),
          createdByUserId: user.userId,
          status: RecordStatus.ACTIVE,
          createdById: user.userId,
        }),
      ),
    );
    return this.getView(user, saved.id);
  }

  async update(user: CurrentUser, id: string, dto: UpdateBankQuestionDto) {
    const item = await this.getEditableOrThrow(user, id);
    if (dto.classLevelId) await this.assertClassLevel(user, dto.classLevelId);
    const prepared = prepareQuestionInput(dto, 0, 'Question');

    await this.saveUnique(() =>
      this.dataSource.getRepository(QuestionBankItem).update(
        { id: item.id },
        {
          type: prepared.type,
          prompt: prepared.prompt,
          options: prepared.options,
          answerKey: prepared.answerKey,
          points: prepared.points.toFixed(2),
          explanation: prepared.explanation,
          contentHash: questionContentHash(prepared),
          updatedById: user.userId,
          ...(dto.classLevelId !== undefined
            ? { classLevelId: dto.classLevelId }
            : {}),
          ...(dto.difficulty !== undefined
            ? { difficulty: dto.difficulty }
            : {}),
          ...(dto.tags !== undefined ? { tags: normalizeTags(dto.tags) } : {}),
        },
      ),
    );
    return this.getView(user, item.id);
  }

  async remove(user: CurrentUser, id: string) {
    const item = await this.getEditableOrThrow(user, id);
    await this.dataSource
      .getRepository(QuestionBankItem)
      .softDelete({ id: item.id });
    return { deleted: true };
  }

  // --------------------------------------------------------- excel import

  /** The blank .xlsx template teachers fill in. */
  importTemplate(): Promise<Buffer> {
    return buildQuestionTemplate();
  }

  /**
   * Reads an uploaded workbook and reports, row by row, what would be
   * imported. Saves nothing: the teacher reviews this, then calls
   * importQuestions with the rows they keep.
   */
  async previewImport(
    user: CurrentUser,
    subjectId: string | undefined,
    file: { originalname?: string; buffer?: Buffer; size?: number } | undefined,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Choose an Excel file (.xlsx) to upload');
    }
    if (!/\.xlsx$/i.test(file.originalname ?? '')) {
      throw new BadRequestException(
        'Only Excel workbooks (.xlsx) can be imported. In Excel, use File → Save As → Excel Workbook.',
      );
    }
    if (file.buffer.length > IMPORT_MAX_FILE_BYTES) {
      throw new BadRequestException('The file is larger than 2 MB');
    }
    if (subjectId) await this.assertCanUseSubject(user, subjectId);

    let parsed: ImportRow[];
    try {
      parsed = await parseQuestionWorkbook(file.buffer);
    } catch (err) {
      if (err instanceof QuestionImportError) {
        throw new AppBadRequestException(
          err.message,
          AppErrorCodes.VALIDATION_ERROR,
        );
      }
      throw err;
    }

    // Run the same checks as the question form, and spot duplicates.
    const rows = parsed.map((row) => {
      let prepared: PreparedQuestion | null = null;
      const errors = [...row.errors];
      if (row.question) {
        try {
          prepared = prepareQuestionInput(row.question, 0, 'Row');
        } catch (err) {
          errors.push(this.validationMessage(err));
        }
      }
      return {
        ...row,
        question: errors.length ? null : row.question,
        errors,
        hash: prepared && !errors.length ? questionContentHash(prepared) : null,
      };
    });

    const inBank = subjectId
      ? await this.existingHashes(
          user,
          subjectId,
          rows.map((r) => r.hash).filter((h): h is string => !!h),
        )
      : new Set<string>();
    const seen = new Set<string>();
    const result = rows.map(({ hash, ...row }) => {
      let duplicate: 'IN_BANK' | 'IN_FILE' | null = null;
      if (hash && inBank.has(hash)) duplicate = 'IN_BANK';
      else if (hash && seen.has(hash)) duplicate = 'IN_FILE';
      if (hash) seen.add(hash);
      return { ...row, duplicate };
    });

    return {
      fileName: (file.originalname ?? '').slice(0, 200),
      rows: result,
      summary: {
        total: result.length,
        ready: result.filter((r) => r.question && !r.duplicate).length,
        withErrors: result.filter((r) => r.errors.length).length,
        duplicates: result.filter((r) => r.duplicate).length,
      },
    };
  }

  /** Saves reviewed questions from an import, skipping duplicates. */
  async importQuestions(user: CurrentUser, dto: ImportQuestionsDto) {
    await this.assertCanUseSubject(user, dto.subjectId);
    if (dto.classLevelId) await this.assertClassLevel(user, dto.classLevelId);

    const prepared = dto.questions.map((q, index) => {
      const p = prepareQuestionInput(q, index);
      return {
        prepared: p,
        hash: questionContentHash(p),
        difficulty: q.difficulty ?? null,
        tags: normalizeTags(q.tags),
      };
    });
    const seen = await this.existingHashes(
      user,
      dto.subjectId,
      prepared.map((p) => p.hash),
    );
    const fresh = prepared.filter(({ hash }) => {
      if (seen.has(hash)) return false;
      seen.add(hash);
      return true;
    });

    if (fresh.length) {
      const repo = this.dataSource.getRepository(QuestionBankItem);
      await this.saveUnique(() =>
        this.dataSource.transaction((manager) =>
          manager.getRepository(QuestionBankItem).save(
            fresh.map(({ prepared: p, hash, difficulty, tags }) =>
              repo.create({
                schoolId: user.schoolId,
                subjectId: dto.subjectId,
                classLevelId: dto.classLevelId ?? null,
                type: p.type,
                prompt: p.prompt,
                options: p.options,
                answerKey: p.answerKey,
                points: p.points.toFixed(2),
                explanation: p.explanation,
                difficulty,
                tags,
                contentHash: hash,
                createdByUserId: user.userId,
                status: RecordStatus.ACTIVE,
                createdById: user.userId,
              }),
            ),
          ),
        ),
      );
    }
    return { saved: fresh.length, duplicates: prepared.length - fresh.length };
  }

  // ---------------------------------------------------------------- exams

  /** Appends bank questions to a draft exam of the same subject. */
  async importIntoExam(
    user: CurrentUser,
    examId: string,
    dto: ImportBankQuestionsDto,
  ) {
    const exam = await this.exams.getExamForStaffOrThrow(user, examId);
    if (exam.examStatus !== OnlineExamStatus.DRAFT) {
      throw new AppConflictException(
        'Questions can only be added while the exam is a draft',
        AppErrorCodes.ONLINE_EXAM_LOCKED,
      );
    }

    const ids = [...new Set(dto.bankItemIds)];
    const items = await this.dataSource.getRepository(QuestionBankItem).find({
      where: { id: In(ids), schoolId: user.schoolId, deletedAt: IsNull() },
    });
    if (items.length !== ids.length) {
      throw new NotFoundException('One or more bank questions were not found');
    }
    if (items.some((item) => item.subjectId !== exam.subjectId)) {
      throw new BadRequestException(
        "Only questions from this exam's subject can be added",
      );
    }

    const existing = await this.attempts.loadQuestions(
      this.dataSource.manager,
      exam.id,
    );
    if (existing.length + items.length > MAX_QUESTIONS_PER_EXAM) {
      throw new BadRequestException(
        `An exam can have at most ${MAX_QUESTIONS_PER_EXAM} questions`,
      );
    }
    const byId = new Map(items.map((item) => [item.id, item]));
    const ordered = ids.map((id) => byId.get(id)!);

    const detail = await this.exams.replaceQuestions(user, exam.id, {
      questions: [...existing, ...ordered].map(toQuestionDto),
    });

    await this.dataSource
      .getRepository(QuestionBankItem)
      .createQueryBuilder()
      .update()
      .set({ usageCount: () => '"usageCount" + 1', lastUsedAt: new Date() })
      .where('id IN (:...ids)', { ids })
      .execute();

    return detail;
  }

  /** Copies an exam's questions into the bank, skipping duplicates. */
  async saveExamToBank(
    user: CurrentUser,
    examId: string,
    dto: SaveExamQuestionsToBankDto,
  ) {
    const exam = await this.exams.getExamForStaffOrThrow(user, examId);
    await this.assertCanUseSubject(user, exam.subjectId);

    let questions = await this.attempts.loadQuestions(
      this.dataSource.manager,
      exam.id,
    );
    if (dto.questionIds?.length) {
      const wanted = new Set(dto.questionIds);
      questions = questions.filter((q) => wanted.has(q.id));
    }
    if (!questions.length) return { saved: 0, duplicates: 0 };

    // If every class on the exam is the same grade, tag the questions with it.
    const levels = new Set(
      (exam.sections ?? [])
        .map((s) => s.section?.classLevelId)
        .filter((id): id is string => !!id),
    );
    const classLevelId = levels.size === 1 ? [...levels][0] : null;

    const prepared = questions.map((q, index) => {
      const p = prepareQuestionInput(toQuestionDto(q), index);
      return { prepared: p, hash: questionContentHash(p) };
    });
    const repo = this.dataSource.getRepository(QuestionBankItem);
    const already = await repo.find({
      where: {
        schoolId: user.schoolId,
        subjectId: exam.subjectId,
        contentHash: In(prepared.map((p) => p.hash)),
        deletedAt: IsNull(),
      },
      select: ['contentHash'],
    });
    const seen = new Set(already.map((a) => a.contentHash));
    const fresh = prepared.filter(({ hash }) => {
      if (seen.has(hash)) return false;
      seen.add(hash);
      return true;
    });

    if (fresh.length) {
      await repo.save(
        fresh.map(({ prepared: p, hash }) =>
          repo.create({
            schoolId: user.schoolId,
            subjectId: exam.subjectId,
            classLevelId,
            type: p.type,
            prompt: p.prompt,
            options: p.options,
            answerKey: p.answerKey,
            points: p.points.toFixed(2),
            explanation: p.explanation,
            difficulty: dto.difficulty ?? null,
            tags: normalizeTags(dto.tags),
            contentHash: hash,
            usageCount: 1,
            lastUsedAt: new Date(),
            createdByUserId: user.userId,
            status: RecordStatus.ACTIVE,
            createdById: user.userId,
          }),
        ),
      );
    }
    return { saved: fresh.length, duplicates: prepared.length - fresh.length };
  }

  // -------------------------------------------------------------- helpers

  private async existingHashes(
    user: CurrentUser,
    subjectId: string,
    hashes: string[],
  ): Promise<Set<string>> {
    if (!hashes.length) return new Set();
    const rows = await this.dataSource.getRepository(QuestionBankItem).find({
      where: {
        schoolId: user.schoolId,
        subjectId,
        contentHash: In(hashes),
        deletedAt: IsNull(),
      },
      select: ['contentHash'],
    });
    return new Set(rows.map((r) => r.contentHash));
  }

  private validationMessage(err: unknown): string {
    const message = (err as { message?: unknown })?.message;
    return typeof message === 'string'
      ? message.replace(/^Row:\s*/, '').replace(/^./, (c) => c.toUpperCase())
      : 'This row could not be read';
  }

  private canManageAll(user: CurrentUser) {
    return !!user.permissions?.includes(PermissionKeys.MANAGE_ONLINE_EXAMS);
  }

  /** null = every subject (managers). */
  private async visibleSubjectIds(user: CurrentUser): Promise<string[] | null> {
    if (this.canManageAll(user)) return null;
    const assignments = await this.dataSource
      .getRepository(TeacherAssignment)
      .find({
        where: {
          teacher: { id: user.userId, schoolId: user.schoolId },
          deletedAt: IsNull(),
        },
        relations: { subject: true },
      });
    return [...new Set(assignments.map((a) => a.subject?.id).filter(Boolean))];
  }

  private async assertCanUseSubject(user: CurrentUser, subjectId: string) {
    const subject = await this.dataSource
      .getRepository(Subject)
      .findOne({ where: { id: subjectId, schoolId: user.schoolId } });
    if (!subject)
      throw new BadRequestException('Subject not found in this school');
    const visible = await this.visibleSubjectIds(user);
    if (visible && !visible.includes(subjectId)) {
      throw new AppForbiddenException(
        'You can only use the question bank for subjects you teach',
        AppErrorCodes.OUT_OF_SCOPE,
      );
    }
  }

  private async assertClassLevel(user: CurrentUser, classLevelId: string) {
    const exists = await this.dataSource
      .getRepository(ClassLevel)
      .exists({ where: { id: classLevelId, schoolId: user.schoolId } });
    if (!exists)
      throw new BadRequestException('Grade not found in this school');
  }

  private async getEditableOrThrow(user: CurrentUser, id: string) {
    const item = await this.dataSource.getRepository(QuestionBankItem).findOne({
      where: { id, schoolId: user.schoolId, deletedAt: IsNull() },
    });
    if (!item) throw new NotFoundException('Question not found');
    if (!this.canManageAll(user) && item.createdByUserId !== user.userId) {
      throw new ForbiddenException('You can only change questions you added');
    }
    return item;
  }

  private async getView(user: CurrentUser, id: string) {
    const item = await this.dataSource.getRepository(QuestionBankItem).findOne({
      where: { id, schoolId: user.schoolId },
      relations: { subject: true, classLevel: true, createdByUser: true },
    });
    if (!item) throw new NotFoundException('Question not found');
    return this.toView(user, item);
  }

  private async saveUnique<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new AppConflictException(
          'This question is already in the bank for this subject',
          AppErrorCodes.DUPLICATE_QUESTION,
        );
      }
      throw err;
    }
  }

  private page<T>(data: T[], total: number, page: number, limit: number) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
    };
  }

  private toView(user: CurrentUser, item: QuestionBankItem) {
    return {
      id: item.id,
      subject: item.subject
        ? { id: item.subject.id, name: item.subject.name }
        : { id: item.subjectId, name: null },
      classLevel: item.classLevel
        ? { id: item.classLevel.id, name: item.classLevel.name }
        : null,
      type: item.type,
      prompt: item.prompt,
      options: item.options,
      correctOptionIds: item.answerKey.correctOptionIds ?? [],
      acceptedAnswers: item.answerKey.acceptedAnswers ?? [],
      points: Number(item.points),
      explanation: item.explanation ?? null,
      difficulty: item.difficulty ?? null,
      tags: item.tags ?? [],
      usageCount: item.usageCount,
      lastUsedAt: item.lastUsedAt ?? null,
      createdBy: item.createdByUser
        ? {
            id: item.createdByUser.id,
            firstName: item.createdByUser.firstName,
            lastName: item.createdByUser.lastName,
          }
        : { id: item.createdByUserId },
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      canEdit: this.canManageAll(user) || item.createdByUserId === user.userId,
    };
  }
}
