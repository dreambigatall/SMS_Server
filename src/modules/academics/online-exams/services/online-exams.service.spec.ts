import { DataSource } from 'typeorm';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { AcademicTerm } from '../../entities/academic-term.entity';
import { AcademicYear } from '../../entities/academic-year.entity';
import { ExamAttempt } from '../../entities/exam-attempt.entity';
import { OnlineExamQuestion } from '../../entities/online-exam-question.entity';
import { OnlineExamSection } from '../../entities/online-exam-section.entity';
import { OnlineExam } from '../../entities/online-exam.entity';
import { Section } from '../../entities/section.entity';
import { Subject } from '../../entities/subject.entity';
import { TeacherAssignment } from '../../entities/teacher-assignment.entity';
import {
  OnlineExamStatus,
  OnlineQuestionType,
} from '../enums/online-exam.enums';
import { OnlineExamAttemptsService } from './online-exam-attempts.service';
import { OnlineExamsService } from './online-exams.service';
import { SebService } from '../seb/seb.service';
import { OnlineExamSebConfig } from '../../entities/online-exam-seb-config.entity';

type RepoMock = Record<string, jest.Mock>;

describe('OnlineExamsService', () => {
  let service: OnlineExamsService;
  let repos: Map<unknown, RepoMock>;
  let sebUrls: Record<string, unknown>;
  let attempts: {
    countQuestions: jest.Mock;
    loadQuestions: jest.Mock;
    finalizeAllInProgress: jest.Mock;
    finalizeExpiredAttempts: jest.Mock;
    logEvent: jest.Mock;
  };

  const manager: CurrentUser = {
    userId: 'admin-1',
    schoolId: 'school-1',
    permissions: ['manage_online_exams'],
  };
  const teacher: CurrentUser = {
    userId: 'teacher-1',
    schoolId: 'school-1',
    permissions: ['author_online_exams'],
  };

  const exam = (overrides: Partial<OnlineExam> = {}) =>
    ({
      id: 'exam-1',
      schoolId: 'school-1',
      subjectId: 'subject-1',
      academicYearId: 'year-1',
      academicTermId: null,
      title: 'Algebra quiz',
      opensAt: new Date(Date.now() - 60_000),
      closesAt: new Date(Date.now() + 3_600_000),
      durationMinutes: 30,
      maxAttempts: 1,
      examStatus: OnlineExamStatus.DRAFT,
      totalPoints: '0.00',
      createdByUserId: 'teacher-1',
      sections: [{ sectionId: 'section-1', deletedAt: null }],
      ...overrides,
    }) as unknown as OnlineExam;

  const repo = (overrides: RepoMock = {}): RepoMock => ({
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    save: jest.fn(async (v) => (Array.isArray(v) ? v : { id: 'new-id', ...v })),
    create: jest.fn((v) => v),
    update: jest.fn(),
    delete: jest.fn(),
    softDelete: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    sebUrls = {};
    repos = new Map<unknown, RepoMock>([
      [OnlineExam, repo({ findOne: jest.fn().mockResolvedValue(exam()) })],
      [OnlineExamSection, repo()],
      [OnlineExamQuestion, repo()],
      [ExamAttempt, repo()],
      [
        Subject,
        repo({ findOne: jest.fn().mockResolvedValue({ id: 'subject-1' }) }),
      ],
      [
        AcademicYear,
        repo({ findOne: jest.fn().mockResolvedValue({ id: 'year-1' }) }),
      ],
      [AcademicTerm, repo()],
      [
        Section,
        repo({ find: jest.fn().mockResolvedValue([{ id: 'section-1' }]) }),
      ],
      [TeacherAssignment, repo()],
      [
        OnlineExamSebConfig,
        repo({ exists: jest.fn().mockResolvedValue(false) }),
      ],
    ]);
    const m = { getRepository: (e: unknown) => repos.get(e) };
    const dataSource = {
      manager: m,
      getRepository: (e: unknown) => repos.get(e),
      transaction: jest.fn(async (work) => work(m)),
    };
    attempts = {
      countQuestions: jest.fn().mockResolvedValue(new Map()),
      loadQuestions: jest.fn().mockResolvedValue([]),
      finalizeAllInProgress: jest.fn(),
      finalizeExpiredAttempts: jest.fn(),
      logEvent: jest.fn(),
    };
    service = new OnlineExamsService(
      dataSource as unknown as DataSource,
      attempts as unknown as OnlineExamAttemptsService,
      {
        sebUrlsFor: () => sebUrls,
        publicApiUrl: 'https://api.school.test',
      } as unknown as SebService,
    );
  });

  const createDto = {
    subjectId: 'subject-1',
    academicYearId: 'year-1',
    title: 'Algebra quiz',
    opensAt: new Date(Date.now() + 60_000).toISOString(),
    closesAt: new Date(Date.now() + 3_600_000).toISOString(),
    durationMinutes: 30,
    sectionIds: ['section-1'],
  };

  it('lets a teacher create an exam only for sections they teach', async () => {
    await expect(service.create(teacher, createDto)).rejects.toMatchObject({
      response: { code: AppErrorCodes.OUT_OF_SCOPE },
    });

    repos
      .get(TeacherAssignment)!
      .find.mockResolvedValue([{ section: { id: 'section-1' } }]);
    await service.create(teacher, createDto);
    expect(repos.get(OnlineExam)!.save).toHaveBeenCalledWith(
      expect.objectContaining({
        examStatus: OnlineExamStatus.DRAFT,
        createdByUserId: 'teacher-1',
      }),
    );
  });

  it('rejects an exam window shorter than a minute', async () => {
    await expect(
      service.create(manager, { ...createDto, closesAt: createDto.opensAt }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.VALIDATION_ERROR },
    });
  });

  it("blocks teachers from other teachers' exams", async () => {
    repos
      .get(OnlineExam)!
      .findOne.mockResolvedValue(exam({ createdByUserId: 'someone-else' }));
    await expect(service.getDetail(teacher, 'exam-1')).rejects.toThrow(
      'You can only manage exams you created',
    );
  });

  it('validates questions and stores the answer key', async () => {
    await expect(
      service.replaceQuestions(manager, 'exam-1', {
        questions: [
          {
            type: OnlineQuestionType.SINGLE_CHOICE,
            prompt: '2 + 2 = ?',
            options: [
              { id: 'a', text: '3' },
              { id: 'b', text: '4' },
            ],
            correctOptionIds: ['a', 'b'],
            points: 1,
          },
        ],
      }),
    ).rejects.toMatchObject({
      response: { message: 'Question 1: exactly one option must be correct' },
    });

    await service.replaceQuestions(manager, 'exam-1', {
      questions: [
        {
          type: OnlineQuestionType.TRUE_FALSE,
          prompt: 'The earth is round',
          correctOptionIds: ['true'],
          points: 2,
        },
        {
          type: OnlineQuestionType.SHORT_ANSWER,
          prompt: 'Capital of Ethiopia?',
          acceptedAnswers: [' Addis Ababa ', 'Addis Ababa'],
          points: 3,
        },
      ],
    });
    const saved = repos.get(OnlineExamQuestion)!.save.mock.calls[0][0];
    expect(saved[0]).toMatchObject({
      position: 1,
      options: [
        { id: 'true', text: 'True' },
        { id: 'false', text: 'False' },
      ],
      answerKey: { correctOptionIds: ['true'] },
    });
    expect(saved[1].answerKey).toEqual({ acceptedAnswers: ['Addis Ababa'] });
    expect(repos.get(OnlineExam)!.update).toHaveBeenCalledWith(
      { id: 'exam-1' },
      expect.objectContaining({ totalPoints: '5.00' }),
    );
  });

  it('locks questions once the exam is published', async () => {
    repos
      .get(OnlineExam)!
      .findOne.mockResolvedValue(
        exam({ examStatus: OnlineExamStatus.PUBLISHED }),
      );
    await expect(
      service.replaceQuestions(manager, 'exam-1', { questions: [] }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_LOCKED },
    });
  });

  it('only allows safe fields to change after publishing', async () => {
    repos
      .get(OnlineExam)!
      .findOne.mockResolvedValue(
        exam({ examStatus: OnlineExamStatus.PUBLISHED }),
      );
    await expect(
      service.update(manager, 'exam-1', { durationMinutes: 90 }),
    ).rejects.toMatchObject({
      response: {
        code: AppErrorCodes.ONLINE_EXAM_LOCKED,
        details: { fields: ['durationMinutes'] },
      },
    });
  });

  it('refuses to publish an exam without questions', async () => {
    await expect(
      service.updateStatus(manager, 'exam-1', {
        status: OnlineExamStatus.PUBLISHED,
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_NOT_READY },
    });
  });

  it('refuses to unpublish once students have started', async () => {
    repos
      .get(OnlineExam)!
      .findOne.mockResolvedValue(
        exam({ examStatus: OnlineExamStatus.PUBLISHED }),
      );
    repos.get(ExamAttempt)!.count.mockResolvedValue(3);
    await expect(
      service.updateStatus(manager, 'exam-1', {
        status: OnlineExamStatus.DRAFT,
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_LOCKED },
    });
  });

  it('submits running attempts when an exam is closed', async () => {
    repos
      .get(OnlineExam)!
      .findOne.mockResolvedValue(
        exam({ examStatus: OnlineExamStatus.PUBLISHED }),
      );
    await service.updateStatus(manager, 'exam-1', {
      status: OnlineExamStatus.CLOSED,
    });
    expect(attempts.finalizeAllInProgress).toHaveBeenCalledWith('exam-1');
  });

  it('caps manual grades at the question points', async () => {
    repos.get(ExamAttempt)!.findOne.mockResolvedValue({
      id: 'attempt-1',
      attemptStatus: 'SUBMITTED',
    });
    attempts.loadQuestions.mockResolvedValue([
      { id: 'q1', position: 1, points: '2.00' },
    ]);
    await expect(
      service.gradeAttempt(manager, 'exam-1', 'attempt-1', {
        grades: [{ questionId: 'q1', awardedPoints: 5 }],
      }),
    ).rejects.toMatchObject({
      response: { message: 'At most 2 points can be awarded for question 1' },
    });
  });

  it('refuses to publish an SEB exam without its config file', async () => {
    repos.get(OnlineExam)!.findOne.mockResolvedValue(
      exam({
        sebRequired: true,
        sebConfigKeys: ['f'.repeat(64)],
      } as Partial<OnlineExam>),
    );
    attempts.countQuestions.mockResolvedValue(new Map([['exam-1', 3]]));
    await expect(
      service.updateStatus(manager, 'exam-1', {
        status: OnlineExamStatus.PUBLISHED,
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.SEB_NOT_CONFIGURED },
    });
  });

  it('normalises and de-duplicates SEB keys', async () => {
    const k = 'A'.repeat(64);
    await service.updateSebSettings(manager, 'exam-1', {
      configKeys: [k, ` ${k.toLowerCase()} `],
    });
    expect(repos.get(OnlineExam)!.update).toHaveBeenCalledWith(
      { id: 'exam-1' },
      expect.objectContaining({ sebConfigKeys: ['a'.repeat(64)] }),
    );
  });

  it('rejects non-.seb uploads', async () => {
    await expect(
      service.uploadSebConfig(manager, 'exam-1', {
        originalname: 'notes.txt',
        buffer: Buffer.from('x'),
      }),
    ).rejects.toThrow('The file must have a .seb extension');
  });

  describe('generated .seb files', () => {
    it('needs the public app URL', async () => {
      await expect(
        service.generateSebConfig(
          manager,
          'exam-1',
          {},
          'http://localhost:3000',
        ),
      ).rejects.toMatchObject({
        response: { code: AppErrorCodes.SEB_NOT_CONFIGURED },
      });
    });

    it('stores the file, registers its Config Key and replaces the old generated key', async () => {
      sebUrls = {
        examStartUrl: 'https://app.school.test/seb/start?exam=exam-1',
        quitUrl: 'https://app.school.test/seb/finished',
        appOrigins: ['https://app.school.test'],
      };
      const oldGenerated = '1'.repeat(64);
      const manual = '2'.repeat(64);
      repos
        .get(OnlineExam)!
        .findOne.mockResolvedValue(
          exam({
            sebConfigKeys: [manual, oldGenerated],
          } as Partial<OnlineExam>),
        );
      repos.get(OnlineExamSebConfig)!.findOne.mockResolvedValue({
        id: 'cfg-1',
        configKey: oldGenerated,
      });

      await service.generateSebConfig(
        manager,
        'exam-1',
        { requireSeb: true },
        'http://localhost:3000',
      );

      const saved = repos.get(OnlineExamSebConfig)!.save.mock.calls[0][0];
      expect(saved).toMatchObject({
        id: 'cfg-1',
        generated: true,
        fileName: 'Algebra_quiz.seb',
        configKey: expect.stringMatching(/^[a-f0-9]{64}$/),
      });
      expect(Buffer.isBuffer(saved.content)).toBe(true);
      const update = repos
        .get(OnlineExam)!
        .update.mock.calls.find((c) => 'sebConfigKeys' in c[1])![1];
      expect(update.sebConfigKeys).toEqual([manual, saved.configKey]);
      expect(update.sebRequired).toBe(true);
    });
  });
});
