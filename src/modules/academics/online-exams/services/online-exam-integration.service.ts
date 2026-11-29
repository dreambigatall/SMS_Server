import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import {
  AppBadRequestException,
  AppConflictException,
} from '../../../../common/errors/app-exceptions';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { Assessment } from '../../entities/assessment.entity';
import { ExamAttempt } from '../../entities/exam-attempt.entity';
import { ExamPeriod } from '../../entities/exam-period.entity';
import { OnlineExamAccommodation } from '../../entities/online-exam-accommodation.entity';
import { OnlineExamScoreLink } from '../../entities/online-exam-score-link.entity';
import { OnlineExam } from '../../entities/online-exam.entity';
import { SectionEnrollment } from '../../entities/section-enrollment.entity';
import { ExamsService } from '../../exams/exams.service';
import { ExamPeriodStatus } from '../../exams/enums/exam-period-status.enum';
import { GradebookService } from '../../gradebook/gradebook.service';
import { AssessmentType } from '../../gradebook/enums/assessment-type.enum';
import {
  ExtendAttemptDto,
  PushScoresDto,
  SetAccommodationDto,
} from '../dto/online-exam.dto';
import {
  AttemptGradingStatus,
  AttemptPolicy,
  ExamAttemptEventType,
  ExamAttemptStatus,
  OnlineExamStatus,
  ScoreTargetType,
} from '../enums/online-exam.enums';
import { roundPoints } from './online-exam-grading';
import { OnlineExamAttemptsService } from './online-exam-attempts.service';
import { OnlineExamsService } from './online-exams.service';

export type SkipReason =
  | 'NO_ATTEMPT'
  | 'NEEDS_MANUAL_GRADING'
  | 'SECTION_NOT_IN_PERIOD'
  | 'SECTION_FAILED';

type ScoreRow = {
  studentId: string;
  sectionId: string;
  score: number;
  attemptNumber: number | null;
};

const FINISHED = [
  ExamAttemptStatus.SUBMITTED,
  ExamAttemptStatus.AUTO_SUBMITTED,
];

/**
 * Connects online exams to the rest of the school: copies scores into the
 * gradebook or a formal exam period (so result formulas and report cards
 * pick them up), and manages extra time for individual students.
 *
 * Score writes go through GradebookService / ExamsService, so their
 * permission checks, period locks, roster validation and audit logs apply.
 */
@Injectable()
export class OnlineExamIntegrationService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly exams: OnlineExamsService,
    private readonly attempts: OnlineExamAttemptsService,
    private readonly gradebook: GradebookService,
    private readonly examPeriods: ExamsService,
  ) {}

  // ------------------------------------------------------------- roster

  /** Everyone the exam is assigned to, with extra time and attempt status. */
  async getRoster(user: CurrentUser, examId: string) {
    const exam = await this.exams.getExamForStaffOrThrow(user, examId);
    const sectionIds = this.sectionIds(exam);
    const [enrollments, accommodations, attempts] = await Promise.all([
      sectionIds.length
        ? this.dataSource.getRepository(SectionEnrollment).find({
            where: {
              schoolId: user.schoolId,
              sectionId: In(sectionIds),
              academicYearId: exam.academicYearId,
              deletedAt: IsNull(),
            },
            relations: { student: true },
          })
        : Promise.resolve([]),
      this.dataSource
        .getRepository(OnlineExamAccommodation)
        .find({ where: { examId: exam.id } }),
      this.dataSource
        .getRepository(ExamAttempt)
        .find({ where: { examId: exam.id, deletedAt: IsNull() } }),
    ]);
    const extra = new Map(accommodations.map((a) => [a.studentId, a]));

    return enrollments
      .filter((e) => e.student && !e.student.deletedAt)
      .sort((a, b) =>
        (a.student.lastName ?? '').localeCompare(b.student.lastName ?? ''),
      )
      .map((e) => {
        const mine = attempts.filter((a) => a.studentId === e.studentId);
        const finished = mine.filter((a) => FINISHED.includes(a.attemptStatus));
        const best = finished.reduce<ExamAttempt | null>(
          (top, a) =>
            !top || Number(a.score ?? -1) > Number(top.score ?? -1) ? a : top,
          null,
        );
        return {
          student: {
            id: e.student.id,
            firstName: e.student.firstName,
            lastName: e.student.lastName,
            admissionNumber: e.student.admissionNumber,
          },
          sectionId: e.sectionId,
          extraMinutes: extra.get(e.studentId)?.extraMinutes ?? 0,
          accommodationNote: extra.get(e.studentId)?.note ?? null,
          attemptsUsed: mine.length,
          inProgress: mine.some(
            (a) => a.attemptStatus === ExamAttemptStatus.IN_PROGRESS,
          ),
          bestScore: best?.score != null ? Number(best.score) : null,
          needsManualGrading: finished.some(
            (a) => a.gradingStatus === AttemptGradingStatus.NEEDS_MANUAL,
          ),
        };
      });
  }

  // ---------------------------------------------------------- extra time

  async setAccommodation(
    user: CurrentUser,
    examId: string,
    dto: SetAccommodationDto,
  ) {
    const exam = await this.exams.getExamForStaffOrThrow(user, examId);
    const enrolled = await this.dataSource
      .getRepository(SectionEnrollment)
      .exists({
        where: {
          schoolId: user.schoolId,
          studentId: dto.studentId,
          sectionId: In(this.sectionIds(exam)),
          academicYearId: exam.academicYearId,
          deletedAt: IsNull(),
        },
      });
    if (!enrolled) {
      throw new BadRequestException('This student is not assigned to the exam');
    }

    const repo = this.dataSource.getRepository(OnlineExamAccommodation);
    if (dto.extraMinutes === 0) {
      await repo.delete({ examId: exam.id, studentId: dto.studentId });
      return { studentId: dto.studentId, extraMinutes: 0 };
    }
    await repo.upsert(
      {
        examId: exam.id,
        studentId: dto.studentId,
        extraMinutes: dto.extraMinutes,
        note: dto.note?.trim() || null,
        updatedById: user.userId,
      },
      ['examId', 'studentId'],
    );
    return {
      studentId: dto.studentId,
      extraMinutes: dto.extraMinutes,
      note: dto.note?.trim() || null,
      // A running attempt keeps its deadline; use "extend" for that.
    };
  }

  /** Gives a running attempt more time (e.g. after a power cut). */
  async extendAttempt(
    user: CurrentUser,
    examId: string,
    attemptId: string,
    dto: ExtendAttemptDto,
  ) {
    const exam = await this.exams.getExamForStaffOrThrow(user, examId);
    return this.dataSource.transaction(async (manager) => {
      const attempt = await manager.getRepository(ExamAttempt).findOne({
        where: { id: attemptId, examId: exam.id, deletedAt: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!attempt) throw new NotFoundException('Attempt not found');
      if (attempt.attemptStatus !== ExamAttemptStatus.IN_PROGRESS) {
        throw new AppConflictException(
          'Only attempts that are still running can be extended',
          AppErrorCodes.ATTEMPT_NOT_IN_PROGRESS,
        );
      }
      const previous = attempt.deadlineAt;
      const base = Math.max(previous.getTime(), Date.now());
      attempt.deadlineAt = new Date(base + dto.minutes * 60_000);
      attempt.updatedById = user.userId;
      await manager.getRepository(ExamAttempt).save(attempt);
      await this.attempts.logEvent(
        attempt.id,
        ExamAttemptEventType.TIME_EXTENDED,
        {
          actorUserId: user.userId,
          details: {
            minutes: dto.minutes,
            reason: dto.reason?.trim() || null,
            previousDeadline: previous.toISOString(),
            newDeadline: attempt.deadlineAt.toISOString(),
          },
        },
        manager,
      );
      return {
        attemptId: attempt.id,
        deadlineAt: attempt.deadlineAt,
        previousDeadline: previous,
      };
    });
  }

  // ---------------------------------------------------------- push scores

  async listScoreLinks(user: CurrentUser, examId: string) {
    const exam = await this.exams.getExamForStaffOrThrow(user, examId);
    return this.dataSource.getRepository(OnlineExamScoreLink).find({
      where: { examId: exam.id },
      order: { pushedAt: 'DESC' },
    });
  }

  async pushScores(user: CurrentUser, examId: string, dto: PushScoresDto) {
    const exam = await this.exams.getExamForStaffOrThrow(user, examId);
    const now = new Date();
    const closed =
      exam.examStatus === OnlineExamStatus.CLOSED ||
      exam.examStatus === OnlineExamStatus.ARCHIVED ||
      (exam.examStatus === OnlineExamStatus.PUBLISHED && exam.closesAt <= now);
    if (!closed) {
      throw new AppConflictException(
        'Close the exam before sending its scores to the gradebook',
        AppErrorCodes.ONLINE_EXAM_NOT_READY,
      );
    }

    await this.attempts.finalizeExpiredAttempts(exam.id);
    const running = await this.dataSource.getRepository(ExamAttempt).count({
      where: {
        examId: exam.id,
        attemptStatus: ExamAttemptStatus.IN_PROGRESS,
        deletedAt: IsNull(),
      },
    });
    if (running) {
      throw new AppConflictException(
        'Some students are still writing (extra time). Push again when they finish.',
        AppErrorCodes.ONLINE_EXAM_NOT_READY,
        { running },
      );
    }

    const totalPoints = Number(exam.totalPoints);
    if (!(totalPoints >= 1)) {
      throw new AppBadRequestException(
        'The exam must be worth at least 1 point to record scores',
        AppErrorCodes.ONLINE_EXAM_NOT_READY,
      );
    }

    const policy = dto.attemptPolicy ?? AttemptPolicy.BEST;
    const { rows, skipped } = await this.collectScores(
      exam,
      policy,
      dto.missingAs ?? 'SKIP',
    );

    const bySection = new Map<string, ScoreRow[]>();
    for (const row of rows) {
      bySection.set(row.sectionId, [
        ...(bySection.get(row.sectionId) ?? []),
        row,
      ]);
    }

    const results =
      dto.target === ScoreTargetType.EXAM_PERIOD
        ? await this.pushToExamPeriod(
            user,
            exam,
            dto,
            bySection,
            skipped,
            policy,
          )
        : await this.pushToGradebook(user, exam, bySection, skipped, policy);

    return {
      target: dto.target,
      attemptPolicy: policy,
      pushed: results.reduce((sum, r) => sum + r.pushed, 0),
      sections: results,
      skipped,
    };
  }

  /** Picks one score per assigned student according to the policy. */
  private async collectScores(
    exam: OnlineExam,
    policy: AttemptPolicy,
    missingAs: 'SKIP' | 'ZERO',
  ) {
    const sectionIds = this.sectionIds(exam);
    const [enrollments, attempts] = await Promise.all([
      this.dataSource.getRepository(SectionEnrollment).find({
        where: {
          schoolId: exam.schoolId,
          sectionId: In(sectionIds),
          academicYearId: exam.academicYearId,
          deletedAt: IsNull(),
        },
        select: ['studentId', 'sectionId'],
      }),
      this.dataSource.getRepository(ExamAttempt).find({
        where: {
          examId: exam.id,
          attemptStatus: In(FINISHED),
          deletedAt: IsNull(),
        },
      }),
    ]);

    const rows: ScoreRow[] = [];
    const skipped: Array<{ studentId: string; reason: SkipReason }> = [];

    for (const { studentId, sectionId } of enrollments) {
      const mine = attempts.filter((a) => a.studentId === studentId);
      if (!mine.length) {
        if (missingAs === 'ZERO') {
          rows.push({ studentId, sectionId, score: 0, attemptNumber: null });
        } else {
          skipped.push({ studentId, reason: 'NO_ATTEMPT' });
        }
        continue;
      }
      const picked = this.pickAttempt(mine, policy);
      // With BEST, any attempt still awaiting marks might end up the best one.
      const unmarked =
        policy === AttemptPolicy.BEST
          ? mine.some((a) => a.gradingStatus !== AttemptGradingStatus.GRADED)
          : picked.gradingStatus !== AttemptGradingStatus.GRADED;
      if (unmarked) {
        skipped.push({ studentId, reason: 'NEEDS_MANUAL_GRADING' });
        continue;
      }
      rows.push({
        studentId,
        sectionId,
        score: Number(picked.score ?? 0),
        attemptNumber: picked.attemptNumber,
      });
    }
    return { rows, skipped };
  }

  private pickAttempt(attempts: ExamAttempt[], policy: AttemptPolicy) {
    if (policy === AttemptPolicy.LATEST) {
      return attempts.reduce((a, b) =>
        b.attemptNumber > a.attemptNumber ? b : a,
      );
    }
    return attempts.reduce((a, b) =>
      Number(b.score ?? 0) > Number(a.score ?? 0) ? b : a,
    );
  }

  private async pushToGradebook(
    user: CurrentUser,
    exam: OnlineExam,
    bySection: Map<string, ScoreRow[]>,
    skipped: Array<{ studentId: string; reason: SkipReason }>,
    policy: AttemptPolicy,
  ) {
    const linkRepo = this.dataSource.getRepository(OnlineExamScoreLink);
    const results: Array<{
      sectionId: string;
      pushed: number;
      assessmentId?: string;
      error?: string;
    }> = [];

    for (const [sectionId, rows] of bySection) {
      try {
        const link = await linkRepo.findOne({
          where: {
            examId: exam.id,
            sectionId,
            targetType: ScoreTargetType.ASSESSMENT,
          },
        });
        let assessmentId = link?.assessmentId ?? null;
        if (assessmentId) {
          const stillThere = await this.dataSource
            .getRepository(Assessment)
            .exists({ where: { id: assessmentId, deletedAt: IsNull() } });
          if (!stillThere) assessmentId = null;
        }
        if (!assessmentId) {
          const created = await this.gradebook.createAssessment(user, {
            sectionId,
            subjectId: exam.subjectId,
            academicYearId: exam.academicYearId,
            academicTermId: exam.academicTermId ?? undefined,
            title: `${exam.title} (online)`.slice(0, 120),
            assessmentType: AssessmentType.QUIZ,
            assessmentDate: exam.closesAt.toISOString().slice(0, 10),
            maxScore: Number(exam.totalPoints),
          });
          assessmentId = created.id;
        }

        await this.gradebook.saveScores(user, assessmentId, {
          scores: rows.map((r) => ({
            studentId: r.studentId,
            score: roundPoints(r.score),
            note: this.note(r),
          })),
        });
        await this.saveLink(linkRepo, link, {
          examId: exam.id,
          sectionId,
          targetType: ScoreTargetType.ASSESSMENT,
          assessmentId,
          examPeriodId: null,
          attemptPolicy: policy,
          pushedCount: rows.length,
          skippedCount: skipped.length,
          pushedById: user.userId,
        });
        results.push({ sectionId, pushed: rows.length, assessmentId });
      } catch (err) {
        results.push({ sectionId, pushed: 0, error: this.errorMessage(err) });
      }
    }
    return results;
  }

  private async pushToExamPeriod(
    user: CurrentUser,
    exam: OnlineExam,
    dto: PushScoresDto,
    bySection: Map<string, ScoreRow[]>,
    skipped: Array<{ studentId: string; reason: SkipReason }>,
    policy: AttemptPolicy,
  ) {
    if (!dto.examPeriodId) {
      throw new BadRequestException(
        'Choose the exam period to record scores in',
      );
    }
    const period = await this.dataSource.getRepository(ExamPeriod).findOne({
      where: { id: dto.examPeriodId, schoolId: exam.schoolId },
      relations: { sections: true },
    });
    if (!period) throw new NotFoundException('Exam period not found');
    if (period.academicYearId !== exam.academicYearId) {
      throw new BadRequestException(
        'The exam period belongs to a different academic year',
      );
    }
    if (
      period.examStatus === ExamPeriodStatus.LOCKED ||
      period.examStatus === ExamPeriodStatus.PUBLISHED
    ) {
      throw new AppConflictException(
        'That exam period is locked; reopen it to record scores',
        AppErrorCodes.ONLINE_EXAM_LOCKED,
      );
    }

    const periodSections = new Set(
      (period.sections ?? [])
        .filter((s) => !s.deletedAt)
        .map((s) => s.sectionId),
    );
    const factor = Number(period.maxScore) / Number(exam.totalPoints);
    const linkRepo = this.dataSource.getRepository(OnlineExamScoreLink);
    const results: Array<{
      sectionId: string;
      pushed: number;
      error?: string;
    }> = [];

    for (const [sectionId, rows] of bySection) {
      if (!periodSections.has(sectionId)) {
        rows.forEach((r) =>
          skipped.push({
            studentId: r.studentId,
            reason: 'SECTION_NOT_IN_PERIOD',
          }),
        );
        results.push({
          sectionId,
          pushed: 0,
          error: 'This class is not part of the exam period',
        });
        continue;
      }
      try {
        await this.examPeriods.saveScores(user, period.id, {
          sectionId,
          subjectId: exam.subjectId,
          academicYearId: exam.academicYearId,
          academicTermId: period.academicTermId ?? undefined,
          scores: rows.map((r) => ({
            studentId: r.studentId,
            // Online points scaled to the period's max score.
            score: Math.min(
              Number(period.maxScore),
              roundPoints(r.score * factor),
            ),
            note: this.note(r),
          })),
        });
        const link = await linkRepo.findOne({
          where: {
            examId: exam.id,
            sectionId,
            targetType: ScoreTargetType.EXAM_PERIOD,
            examPeriodId: period.id,
          },
        });
        await this.saveLink(linkRepo, link, {
          examId: exam.id,
          sectionId,
          targetType: ScoreTargetType.EXAM_PERIOD,
          assessmentId: null,
          examPeriodId: period.id,
          attemptPolicy: policy,
          pushedCount: rows.length,
          skippedCount: skipped.length,
          pushedById: user.userId,
        });
        results.push({ sectionId, pushed: rows.length });
      } catch (err) {
        results.push({ sectionId, pushed: 0, error: this.errorMessage(err) });
      }
    }
    return results;
  }

  private async saveLink(
    repo: Repository<OnlineExamScoreLink>,
    existing: OnlineExamScoreLink | null,
    values: Omit<
      OnlineExamScoreLink,
      'id' | 'exam' | 'createdAt' | 'updatedAt' | 'pushedAt'
    >,
  ) {
    await repo.save(
      repo.create({
        ...(existing ? { id: existing.id } : {}),
        ...values,
        pushedAt: new Date(),
      }),
    );
  }

  private note(row: ScoreRow) {
    return row.attemptNumber
      ? `Online exam, attempt ${row.attemptNumber}`
      : 'Online exam not taken';
  }

  private sectionIds(exam: OnlineExam) {
    return (exam.sections ?? [])
      .filter((s) => !s.deletedAt)
      .map((s) => s.sectionId);
  }

  private errorMessage(err: unknown) {
    const response = (err as { response?: { message?: unknown } }).response;
    // Only surface messages from our own HTTP exceptions, never raw errors.
    if (typeof response?.message === 'string') return response.message;
    return 'Could not save scores for this class';
  }
}
