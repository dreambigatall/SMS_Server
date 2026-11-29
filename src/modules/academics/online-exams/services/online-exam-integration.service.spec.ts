import { DataSource } from 'typeorm';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { Assessment } from '../../entities/assessment.entity';
import { ExamAttempt } from '../../entities/exam-attempt.entity';
import { ExamPeriod } from '../../entities/exam-period.entity';
import { OnlineExamAccommodation } from '../../entities/online-exam-accommodation.entity';
import { OnlineExamScoreLink } from '../../entities/online-exam-score-link.entity';
import { OnlineExam } from '../../entities/online-exam.entity';
import { SectionEnrollment } from '../../entities/section-enrollment.entity';
import { ExamsService } from '../../exams/exams.service';
import { GradebookService } from '../../gradebook/gradebook.service';
import {
  AttemptGradingStatus,
  AttemptPolicy,
  ExamAttemptStatus,
  OnlineExamStatus,
  ScoreTargetType,
} from '../enums/online-exam.enums';
import { OnlineExamAttemptsService } from './online-exam-attempts.service';
import { OnlineExamIntegrationService } from './online-exam-integration.service';
import { OnlineExamsService } from './online-exams.service';

type RepoMock = Record<string, jest.Mock>;

describe('OnlineExamIntegrationService', () => {
  let service: OnlineExamIntegrationService;
  let repos: Map<unknown, RepoMock>;
  let gradebook: { createAssessment: jest.Mock; saveScores: jest.Mock };
  let examPeriods: { saveScores: jest.Mock };
  let attempts: { finalizeExpiredAttempts: jest.Mock; logEvent: jest.Mock };
  let exams: { getExamForStaffOrThrow: jest.Mock };

  const user: CurrentUser = {
    userId: 'teacher-1',
    schoolId: 'school-1',
    permissions: ['manage_online_exams'],
  };

  const closedExam = (overrides: Partial<OnlineExam> = {}) =>
    ({
      id: 'exam-1',
      schoolId: 'school-1',
      subjectId: 'subject-1',
      academicYearId: 'year-1',
      academicTermId: 'term-1',
      title: 'Algebra quiz',
      examStatus: OnlineExamStatus.CLOSED,
      closesAt: new Date('2026-11-20T12:00:00Z'),
      totalPoints: '20.00',
      sections: [
        { sectionId: 'sec-a', deletedAt: null },
        { sectionId: 'sec-b', deletedAt: null },
      ],
      ...overrides,
    }) as unknown as OnlineExam;

  const attempt = (
    studentId: string,
    attemptNumber: number,
    score: string,
    gradingStatus = AttemptGradingStatus.GRADED,
  ) => ({
    studentId,
    attemptNumber,
    score,
    gradingStatus,
    attemptStatus: ExamAttemptStatus.SUBMITTED,
  });

  const repo = (overrides: RepoMock = {}): RepoMock => ({
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    exists: jest.fn().mockResolvedValue(true),
    save: jest.fn(async (v) => v),
    create: jest.fn((v) => v),
    upsert: jest.fn(),
    delete: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    repos = new Map<unknown, RepoMock>([
      [
        SectionEnrollment,
        repo({
          find: jest.fn().mockResolvedValue([
            { studentId: 's1', sectionId: 'sec-a' },
            { studentId: 's2', sectionId: 'sec-a' },
            { studentId: 's3', sectionId: 'sec-b' },
            { studentId: 's4', sectionId: 'sec-b' },
          ]),
        }),
      ],
      [
        ExamAttempt,
        repo({
          find: jest
            .fn()
            .mockResolvedValue([
              attempt('s1', 1, '12.00'),
              attempt('s1', 2, '16.00'),
              attempt('s2', 1, '9.00', AttemptGradingStatus.NEEDS_MANUAL),
              attempt('s3', 1, '15.00'),
            ]),
        }),
      ],
      [OnlineExamScoreLink, repo()],
      [Assessment, repo()],
      [ExamPeriod, repo()],
      [OnlineExamAccommodation, repo()],
    ]);
    const manager = { getRepository: (e: unknown) => repos.get(e) };
    const dataSource = {
      manager,
      getRepository: (e: unknown) => repos.get(e),
      transaction: jest.fn(async (work) => work(manager)),
    };
    gradebook = {
      createAssessment: jest.fn(async (_u, dto) => ({
        id: `assessment-${dto.sectionId}`,
      })),
      saveScores: jest.fn(),
    };
    examPeriods = { saveScores: jest.fn() };
    attempts = { finalizeExpiredAttempts: jest.fn(), logEvent: jest.fn() };
    exams = {
      getExamForStaffOrThrow: jest.fn().mockResolvedValue(closedExam()),
    };
    service = new OnlineExamIntegrationService(
      dataSource as unknown as DataSource,
      exams as unknown as OnlineExamsService,
      attempts as unknown as OnlineExamAttemptsService,
      gradebook as unknown as GradebookService,
      examPeriods as unknown as ExamsService,
    );
  });

  it('refuses to push while the exam is still open', async () => {
    exams.getExamForStaffOrThrow.mockResolvedValue(
      closedExam({
        examStatus: OnlineExamStatus.PUBLISHED,
        closesAt: new Date(Date.now() + 60_000),
      }),
    );
    await expect(
      service.pushScores(user, 'exam-1', {
        target: ScoreTargetType.ASSESSMENT,
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_NOT_READY },
    });
  });

  it('refuses to push while someone is still writing', async () => {
    repos.get(ExamAttempt)!.count.mockResolvedValue(1);
    await expect(
      service.pushScores(user, 'exam-1', {
        target: ScoreTargetType.ASSESSMENT,
      }),
    ).rejects.toMatchObject({ response: { details: { running: 1 } } });
    expect(attempts.finalizeExpiredAttempts).toHaveBeenCalledWith('exam-1');
  });

  it('creates one gradebook quiz per class and records best scores', async () => {
    const result = await service.pushScores(user, 'exam-1', {
      target: ScoreTargetType.ASSESSMENT,
    });

    expect(gradebook.createAssessment).toHaveBeenCalledTimes(2);
    expect(gradebook.createAssessment).toHaveBeenCalledWith(
      user,
      expect.objectContaining({
        sectionId: 'sec-a',
        subjectId: 'subject-1',
        academicTermId: 'term-1',
        assessmentType: 'QUIZ',
        maxScore: 20,
        assessmentDate: '2026-11-20',
        title: 'Algebra quiz (online)',
      }),
    );
    expect(gradebook.saveScores).toHaveBeenCalledWith(
      user,
      'assessment-sec-a',
      {
        scores: [
          { studentId: 's1', score: 16, note: 'Online exam, attempt 2' },
        ],
      },
    );
    expect(result.pushed).toBe(2);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        { studentId: 's2', reason: 'NEEDS_MANUAL_GRADING' },
        { studentId: 's4', reason: 'NO_ATTEMPT' },
      ]),
    );
    expect(repos.get(OnlineExamScoreLink)!.save).toHaveBeenCalledTimes(2);
  });

  it('reuses the gradebook quiz on a second push', async () => {
    repos.get(OnlineExamScoreLink)!.findOne.mockResolvedValue({
      id: 'link-1',
      assessmentId: 'existing-assessment',
    });
    await service.pushScores(user, 'exam-1', {
      target: ScoreTargetType.ASSESSMENT,
    });
    expect(gradebook.createAssessment).not.toHaveBeenCalled();
    expect(gradebook.saveScores).toHaveBeenCalledWith(
      user,
      'existing-assessment',
      expect.anything(),
    );
  });

  it('uses the latest attempt and records missing students as zero when asked', async () => {
    await service.pushScores(user, 'exam-1', {
      target: ScoreTargetType.ASSESSMENT,
      attemptPolicy: AttemptPolicy.LATEST,
      missingAs: 'ZERO',
    });
    const secB = gradebook.saveScores.mock.calls.find(
      (c) => c[1] === 'assessment-sec-b',
    );
    expect(secB?.[2].scores).toEqual([
      { studentId: 's3', score: 15, note: 'Online exam, attempt 1' },
      { studentId: 's4', score: 0, note: 'Online exam not taken' },
    ]);
  });

  it('scales scores into an exam period and skips classes outside it', async () => {
    repos.get(ExamPeriod)!.findOne.mockResolvedValue({
      id: 'period-1',
      academicYearId: 'year-1',
      academicTermId: 'term-1',
      examStatus: 'OPEN',
      maxScore: '100.00',
      sections: [{ sectionId: 'sec-a', deletedAt: null }],
    });

    const result = await service.pushScores(user, 'exam-1', {
      target: ScoreTargetType.EXAM_PERIOD,
      examPeriodId: 'period-1',
    });

    expect(examPeriods.saveScores).toHaveBeenCalledTimes(1);
    expect(examPeriods.saveScores).toHaveBeenCalledWith(user, 'period-1', {
      sectionId: 'sec-a',
      subjectId: 'subject-1',
      academicYearId: 'year-1',
      academicTermId: 'term-1',
      scores: [{ studentId: 's1', score: 80, note: 'Online exam, attempt 2' }],
    });
    expect(result.skipped).toContainEqual({
      studentId: 's3',
      reason: 'SECTION_NOT_IN_PERIOD',
    });
  });

  it('refuses a locked exam period', async () => {
    repos.get(ExamPeriod)!.findOne.mockResolvedValue({
      id: 'period-1',
      academicYearId: 'year-1',
      examStatus: 'LOCKED',
      maxScore: '100.00',
      sections: [],
    });
    await expect(
      service.pushScores(user, 'exam-1', {
        target: ScoreTargetType.EXAM_PERIOD,
        examPeriodId: 'period-1',
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_LOCKED },
    });
  });

  it('reports a class whose save fails without aborting the others', async () => {
    gradebook.saveScores
      .mockRejectedValueOnce({ response: { message: 'Not your class' } })
      .mockResolvedValueOnce(undefined);
    const result = await service.pushScores(user, 'exam-1', {
      target: ScoreTargetType.ASSESSMENT,
    });
    expect(result.sections).toEqual([
      expect.objectContaining({
        sectionId: 'sec-a',
        pushed: 0,
        error: 'Not your class',
      }),
      expect.objectContaining({ sectionId: 'sec-b', pushed: 1 }),
    ]);
  });

  it('extends a running attempt from now if its deadline already passed', async () => {
    const past = new Date(Date.now() - 60_000);
    const running = {
      id: 'attempt-1',
      attemptStatus: ExamAttemptStatus.IN_PROGRESS,
      deadlineAt: past,
    };
    repos.get(ExamAttempt)!.findOne.mockResolvedValue(running);

    const result = await service.extendAttempt(user, 'exam-1', 'attempt-1', {
      minutes: 10,
    });
    const gained = result.deadlineAt.getTime() - Date.now();
    expect(gained).toBeGreaterThan(9.9 * 60_000);
    expect(attempts.logEvent).toHaveBeenCalledWith(
      'attempt-1',
      'TIME_EXTENDED',
      expect.objectContaining({ actorUserId: 'teacher-1' }),
      expect.anything(),
    );
  });

  it('does not extend finished attempts', async () => {
    repos.get(ExamAttempt)!.findOne.mockResolvedValue({
      id: 'attempt-1',
      attemptStatus: ExamAttemptStatus.SUBMITTED,
      deadlineAt: new Date(),
    });
    await expect(
      service.extendAttempt(user, 'exam-1', 'attempt-1', { minutes: 5 }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ATTEMPT_NOT_IN_PROGRESS },
    });
  });

  it('only grants extra time to students assigned to the exam', async () => {
    repos.get(SectionEnrollment)!.exists.mockResolvedValue(false);
    await expect(
      service.setAccommodation(user, 'exam-1', {
        studentId: 'stranger',
        extraMinutes: 15,
      }),
    ).rejects.toThrow('This student is not assigned to the exam');

    repos.get(SectionEnrollment)!.exists.mockResolvedValue(true);
    await service.setAccommodation(user, 'exam-1', {
      studentId: 's1',
      extraMinutes: 0,
    });
    expect(repos.get(OnlineExamAccommodation)!.delete).toHaveBeenCalledWith({
      examId: 'exam-1',
      studentId: 's1',
    });
  });
});
