import { DataSource } from 'typeorm';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { StudentProfile } from '../../../users/entities/student-profile.entity';
import { ExamAttemptAnswer } from '../../entities/exam-attempt-answer.entity';
import { ExamAttemptEvent } from '../../entities/exam-attempt-event.entity';
import { ExamAttempt } from '../../entities/exam-attempt.entity';
import { OnlineExamQuestion } from '../../entities/online-exam-question.entity';
import { OnlineExamSection } from '../../entities/online-exam-section.entity';
import { OnlineExam } from '../../entities/online-exam.entity';
import { SectionEnrollment } from '../../entities/section-enrollment.entity';
import {
  AttemptGradingStatus,
  ExamAttemptStatus,
  OnlineExamStatus,
  OnlineQuestionType,
  ResultsVisibility,
} from '../enums/online-exam.enums';
import { OnlineExamAttemptsService } from './online-exam-attempts.service';
import { ConfigService } from '@nestjs/config';
import { OnlineExamSebConfig } from '../../entities/online-exam-seb-config.entity';
import { OnlineExamAccommodation } from '../../entities/online-exam-accommodation.entity';
import { sebHash } from '../seb/seb-verification';
import { SebService } from '../seb/seb.service';

const SEB_KEY = 'e'.repeat(64);
const sebService = new SebService({
  get: (k: string) =>
    ({
      JWT_SECRET: 'spec-secret',
      PUBLIC_APP_URL: 'https://app.school.test',
      SEB_LINK_TTL_SECONDS: 600,
    })[k],
  getOrThrow: () => 'spec-secret',
} as unknown as ConfigService);

type RepoMock = Record<string, jest.Mock>;

describe('OnlineExamAttemptsService', () => {
  let service: OnlineExamAttemptsService;
  let repos: Map<unknown, RepoMock>;

  const student: CurrentUser = {
    userId: 'user-s',
    schoolId: 'school-1',
    permissions: ['take_online_exams'],
  };

  const openExam = (overrides: Partial<OnlineExam> = {}) =>
    ({
      id: 'exam-1',
      schoolId: 'school-1',
      academicYearId: 'year-1',
      title: 'Quiz',
      opensAt: new Date(Date.now() - 60_000),
      closesAt: new Date(Date.now() + 3_600_000),
      durationMinutes: 20,
      maxAttempts: 1,
      examStatus: OnlineExamStatus.PUBLISHED,
      resultsVisibility: ResultsVisibility.AFTER_SUBMIT,
      shuffleQuestions: false,
      shuffleOptions: false,
      totalPoints: '3.00',
      sections: [{ sectionId: 'section-1', deletedAt: null }],
      ...overrides,
    }) as unknown as OnlineExam;

  const questions = [
    {
      id: 'q1',
      position: 1,
      type: OnlineQuestionType.SINGLE_CHOICE,
      prompt: 'Pick b',
      options: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
      ],
      answerKey: { correctOptionIds: ['b'] },
      points: '1.00',
    },
    {
      id: 'q2',
      position: 2,
      type: OnlineQuestionType.SHORT_ANSWER,
      prompt: 'Explain',
      options: [],
      answerKey: { acceptedAnswers: [] },
      points: '2.00',
    },
  ];

  const repo = (overrides: RepoMock = {}): RepoMock => ({
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    save: jest.fn(async (v) =>
      Array.isArray(v) ? v : { id: 'attempt-new', ...v },
    ),
    create: jest.fn((v) => v),
    insert: jest.fn(),
    upsert: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    repos = new Map<unknown, RepoMock>([
      [
        StudentProfile,
        repo({
          findOne: jest.fn().mockResolvedValue({ studentId: 'student-1' }),
        }),
      ],
      [
        SectionEnrollment,
        repo({
          find: jest
            .fn()
            .mockResolvedValue([
              { sectionId: 'section-1', academicYearId: 'year-1' },
            ]),
        }),
      ],
      [OnlineExam, repo({ findOne: jest.fn().mockResolvedValue(openExam()) })],
      [OnlineExamSection, repo()],
      [
        OnlineExamQuestion,
        repo({ find: jest.fn().mockResolvedValue(questions) }),
      ],
      [ExamAttempt, repo()],
      [ExamAttemptAnswer, repo()],
      [ExamAttemptEvent, repo()],
      [
        OnlineExamSebConfig,
        repo({ exists: jest.fn().mockResolvedValue(true) }),
      ],
      [OnlineExamAccommodation, repo()],
    ]);
    const manager = { getRepository: (e: unknown) => repos.get(e) };
    const dataSource = {
      manager,
      getRepository: (e: unknown) => repos.get(e),
      transaction: jest.fn(async (work) => work(manager)),
    };
    service = new OnlineExamAttemptsService(
      dataSource as unknown as DataSource,
      sebService,
    );
  });

  it('only lets student accounts take exams', async () => {
    repos.get(StudentProfile)!.findOne.mockResolvedValue(null);
    await expect(service.startAttempt(student, 'exam-1', {})).rejects.toThrow(
      'Only student accounts can take exams',
    );
  });

  it('rejects exams that are not assigned to the student class', async () => {
    repos
      .get(OnlineExam)!
      .findOne.mockResolvedValue(
        openExam({ sections: [{ sectionId: 'other' }] as never }),
      );
    await expect(
      service.startAttempt(student, 'exam-1', {}),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_NOT_ASSIGNED },
    });
  });

  it('rejects exams outside their window', async () => {
    repos
      .get(OnlineExam)!
      .findOne.mockResolvedValue(
        openExam({ opensAt: new Date(Date.now() + 60_000) }),
      );
    await expect(
      service.startAttempt(student, 'exam-1', {}),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_NOT_OPEN },
    });
  });

  it('enforces the attempt limit', async () => {
    repos.get(ExamAttempt)!.count.mockResolvedValue(1);
    await expect(
      service.startAttempt(student, 'exam-1', {}),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ATTEMPTS_EXHAUSTED },
    });
  });

  it('starts an attempt with a server-side deadline and hides the answer key', async () => {
    const view = await service.startAttempt(student, 'exam-1', {
      ip: '10.0.0.1',
    });

    const saved = repos.get(ExamAttempt)!.save.mock.calls[0][0];
    const minutes =
      (saved.deadlineAt.getTime() - saved.startedAt.getTime()) / 60_000;
    expect(minutes).toBeCloseTo(20, 1);
    expect(saved).toMatchObject({
      attemptNumber: 1,
      attemptStatus: ExamAttemptStatus.IN_PROGRESS,
      studentId: 'student-1',
      maxScore: '3.00',
    });
    expect(view.questions).toHaveLength(2);
    expect(JSON.stringify(view.questions)).not.toContain('correctOptionIds');
    expect(JSON.stringify(view.questions)).not.toContain('answerKey');
  });

  it('adds a student accommodation to the time limit and the closing time', async () => {
    const closesAt = new Date(Date.now() + 5 * 60_000);
    repos.get(OnlineExam)!.findOne.mockResolvedValue(openExam({ closesAt }));
    repos
      .get(OnlineExamAccommodation)!
      .findOne.mockResolvedValue({ extraMinutes: 10 });
    await service.startAttempt(student, 'exam-1', {});
    const saved = repos.get(ExamAttempt)!.save.mock.calls[0][0];
    expect(saved.deadlineAt.getTime()).toBe(closesAt.getTime() + 10 * 60_000);
  });

  it('caps the deadline at the exam closing time', async () => {
    const closesAt = new Date(Date.now() + 5 * 60_000);
    repos.get(OnlineExam)!.findOne.mockResolvedValue(openExam({ closesAt }));
    await service.startAttempt(student, 'exam-1', {});
    const saved = repos.get(ExamAttempt)!.save.mock.calls[0][0];
    expect(saved.deadlineAt.getTime()).toBe(closesAt.getTime());
  });

  it('resumes the running attempt instead of creating a second one', async () => {
    repos.get(ExamAttempt)!.findOne.mockResolvedValue({
      id: 'attempt-1',
      attemptStatus: ExamAttemptStatus.IN_PROGRESS,
      deadlineAt: new Date(Date.now() + 600_000),
      startedAt: new Date(),
      shuffleSeed: 7,
    });
    const view = await service.startAttempt(student, 'exam-1', {});
    expect(view.attempt.id).toBe('attempt-1');
    expect(repos.get(ExamAttempt)!.save).not.toHaveBeenCalled();
  });

  it('rejects late answers and auto-submits the attempt', async () => {
    const late = {
      id: 'attempt-1',
      examId: 'exam-1',
      attemptStatus: ExamAttemptStatus.IN_PROGRESS,
      deadlineAt: new Date(Date.now() - 120_000),
      exam: openExam(),
    };
    repos.get(ExamAttempt)!.findOne.mockResolvedValue(late);

    await expect(
      service.saveAnswer(
        student,
        'attempt-1',
        'q1',
        { answer: { optionId: 'b' } },
        {},
      ),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ATTEMPT_DEADLINE_PASSED },
    });
    expect(late.attemptStatus).toBe(ExamAttemptStatus.AUTO_SUBMITTED);
    expect(repos.get(ExamAttemptAnswer)!.upsert).not.toHaveBeenCalled();
  });

  it('rejects answers that reference unknown options', async () => {
    repos.get(ExamAttempt)!.findOne.mockResolvedValue({
      id: 'attempt-1',
      examId: 'exam-1',
      attemptStatus: ExamAttemptStatus.IN_PROGRESS,
      deadlineAt: new Date(Date.now() + 600_000),
      exam: openExam(),
    });
    repos.get(OnlineExamQuestion)!.findOne.mockResolvedValue(questions[0]);

    await expect(
      service.saveAnswer(
        student,
        'attempt-1',
        'q1',
        { answer: { optionId: 'nope' } },
        {},
      ),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.INVALID_ANSWER },
    });
  });

  it('grades on submit and flags questions that need a teacher', async () => {
    const attempt = {
      id: 'attempt-1',
      examId: 'exam-1',
      attemptStatus: ExamAttemptStatus.IN_PROGRESS,
      deadlineAt: new Date(Date.now() + 600_000),
      maxScore: '3.00',
      exam: openExam(),
    };
    repos.get(ExamAttempt)!.findOne.mockResolvedValue(attempt);
    repos.get(ExamAttemptAnswer)!.find.mockResolvedValue([
      { questionId: 'q1', answer: { optionId: 'b' } },
      { questionId: 'q2', answer: { text: 'Because...' } },
    ]);

    await service.finalizeAttempt('attempt-1', ExamAttemptStatus.SUBMITTED);

    expect(attempt).toMatchObject({
      attemptStatus: ExamAttemptStatus.SUBMITTED,
      score: '1.00',
      gradingStatus: AttemptGradingStatus.NEEDS_MANUAL,
    });
  });

  it('is idempotent for attempts that are already finished', async () => {
    repos.get(ExamAttempt)!.findOne.mockResolvedValue({
      id: 'attempt-1',
      attemptStatus: ExamAttemptStatus.SUBMITTED,
    });
    await service.finalizeAttempt('attempt-1', ExamAttemptStatus.SUBMITTED);
    expect(repos.get(ExamAttempt)!.save).not.toHaveBeenCalled();
  });

  it('hides results until the exam closes when configured', async () => {
    repos.get(ExamAttempt)!.findOne.mockResolvedValue({
      id: 'attempt-1',
      attemptStatus: ExamAttemptStatus.SUBMITTED,
      score: '1.00',
      maxScore: '3.00',
      exam: openExam({ resultsVisibility: ResultsVisibility.AFTER_CLOSE }),
    });
    const result = await service.getResult(student, 'attempt-1');
    expect(result.resultsVisible).toBe(false);
    expect(result).not.toHaveProperty('score');
  });

  it('shows the score but not the answer key while the exam is still open', async () => {
    repos.get(ExamAttempt)!.findOne.mockResolvedValue({
      id: 'attempt-1',
      attemptStatus: ExamAttemptStatus.SUBMITTED,
      score: '1.00',
      maxScore: '3.00',
      exam: openExam(),
    });
    const result = await service.getResult(student, 'attempt-1');
    expect(result).toMatchObject({
      resultsVisible: true,
      score: 1,
      answerKeyVisible: false,
    });
    expect(JSON.stringify(result)).not.toContain('correctOptionIds');
  });

  describe('Safe Exam Browser', () => {
    const sebExam = () =>
      openExam({
        sebRequired: true,
        sebConfigKeys: [SEB_KEY],
        sebBrowserExamKeys: [],
      } as Partial<OnlineExam>);
    const url =
      'https://api.school.test/api/student/online-exams/exam-1/attempts';

    beforeEach(() => {
      repos.get(OnlineExam)!.findOne.mockResolvedValue(sebExam());
    });

    it('refuses to start outside SEB', async () => {
      await expect(
        service.startAttempt(student, 'exam-1', {
          seb: { absoluteUrl: url, userAgent: 'Chrome' },
        }),
      ).rejects.toMatchObject({
        response: { code: AppErrorCodes.SEB_REQUIRED },
      });
      expect(repos.get(ExamAttempt)!.save).not.toHaveBeenCalled();
    });

    it('starts inside SEB and records it on the attempt', async () => {
      await service.startAttempt(student, 'exam-1', {
        seb: { absoluteUrl: url, configKeyHash: sebHash(url, SEB_KEY) },
      });
      expect(repos.get(ExamAttempt)!.save.mock.calls[0][0]).toMatchObject({
        startedInSeb: true,
      });
    });

    it('logs and blocks answers sent from a normal browser', async () => {
      repos.get(ExamAttempt)!.findOne.mockResolvedValue({
        id: 'attempt-1',
        examId: 'exam-1',
        attemptStatus: ExamAttemptStatus.IN_PROGRESS,
        deadlineAt: new Date(Date.now() + 600_000),
        exam: sebExam(),
      });

      await expect(
        service.saveAnswer(
          student,
          'attempt-1',
          'q1',
          { answer: { optionId: 'b' } },
          { seb: { absoluteUrl: url } },
        ),
      ).rejects.toMatchObject({
        response: { code: AppErrorCodes.SEB_REQUIRED },
      });
      expect(repos.get(ExamAttemptEvent)!.save).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'SEB_CHECK_FAILED',
          details: expect.objectContaining({ reason: 'NOT_IN_SEB' }),
        }),
      );
      expect(repos.get(ExamAttemptAnswer)!.upsert).not.toHaveBeenCalled();
    });

    describe('per-attempt SEB pass', () => {
      const SEB_UA = 'Mozilla/5.0 Chrome/152 SEB/3.10.3 (x64)';
      const inProgress = () => ({
        id: 'attempt-1',
        examId: 'exam-1',
        userId: 'user-s',
        attemptStatus: ExamAttemptStatus.IN_PROGRESS,
        deadlineAt: new Date(Date.now() + 600_000),
        exam: sebExam(),
      });
      const pass = (ua = SEB_UA) =>
        sebService.createAttemptToken(
          { id: 'attempt-1', userId: 'user-s' },
          ua,
        );
      const saveWith = (attemptToken: string | undefined, userAgent: string) =>
        service.saveAnswer(
          student,
          'attempt-1',
          'q1',
          { answer: { optionId: 'nope' } },
          {
            userAgent,
            // Stale key hash: computed for a different page URL.
            seb: {
              absoluteUrl: url,
              jsPageUrl: 'https://app.school.test/seb/attempt/attempt-1',
              jsConfigKeyHash: sebHash(
                'https://app.school.test/seb/start',
                SEB_KEY,
              ),
              attemptToken,
            },
          },
        );

      beforeEach(() => {
        repos.get(ExamAttempt)!.findOne.mockResolvedValue(inProgress());
        repos.get(OnlineExamQuestion)!.findOne.mockResolvedValue(questions[0]);
      });

      it('is handed out when the start passes the key check', async () => {
        const view = await service.startAttempt(student, 'exam-1', {
          userAgent: SEB_UA,
          seb: { absoluteUrl: url, configKeyHash: sebHash(url, SEB_KEY) },
        });
        expect(view).toHaveProperty('sebSessionToken');
        const token = (view as { sebSessionToken?: string }).sebSessionToken;
        expect(
          sebService.verifyAttemptToken(
            token,
            { id: view.attempt.id, userId: 'user-s' },
            SEB_UA,
          ),
        ).toBe(true);
      });

      it('lets later requests through when the key hashes went stale', async () => {
        // Gets past the SEB check and fails on the (deliberately) bad answer.
        await expect(saveWith(pass(), SEB_UA)).rejects.toMatchObject({
          response: { code: AppErrorCodes.INVALID_ANSWER },
        });
        expect(repos.get(ExamAttemptEvent)!.save).not.toHaveBeenCalledWith(
          expect.objectContaining({ type: 'SEB_CHECK_FAILED' }),
        );
      });

      it('is refused from another browser or for another attempt', async () => {
        await expect(saveWith(pass(), 'Chrome/158')).rejects.toMatchObject({
          response: { code: AppErrorCodes.SEB_REQUIRED },
        });
        const other = sebService.createAttemptToken(
          { id: 'attempt-2', userId: 'user-s' },
          SEB_UA,
        );
        await expect(saveWith(other, SEB_UA)).rejects.toMatchObject({
          response: { code: AppErrorCodes.SEB_REQUIRED },
        });
        await expect(saveWith('forged', SEB_UA)).rejects.toMatchObject({
          response: { code: AppErrorCodes.SEB_REQUIRED },
        });
      });

      it('is not needed for exams without SEB', async () => {
        repos.get(ExamAttempt)!.findOne.mockResolvedValue({
          ...inProgress(),
          exam: openExam(),
        });
        const view = await service.getAttempt(student, 'attempt-1', {
          userAgent: SEB_UA,
        });
        expect(view).not.toHaveProperty('sebSessionToken');
      });
    });

    it('issues a signed sebs:// launch link', async () => {
      const launch = await service.createSebLaunch(
        student,
        'exam-1',
        'https://api.school.test',
      );
      expect(launch.sebUrl).toMatch(
        /^sebs:\/\/api\.school\.test\/api\/seb\/config\/.+\.seb$/,
      );
      const token = launch.downloadUrl
        .split('/')
        .pop()!
        .replace(/\.seb$/, '');
      expect(sebService.verifyLinkToken(token).examId).toBe('exam-1');
    });

    it('does not issue launch links for exams without SEB', async () => {
      repos.get(OnlineExam)!.findOne.mockResolvedValue(openExam());
      await expect(
        service.createSebLaunch(student, 'exam-1', 'https://api.school.test'),
      ).rejects.toMatchObject({
        response: { code: AppErrorCodes.SEB_NOT_CONFIGURED },
      });
    });
  });
});
