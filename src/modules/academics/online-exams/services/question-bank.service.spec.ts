import { DataSource } from 'typeorm';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import { CurrentUser } from '../../../auth/decorators/current-user.decorator';
import { ClassLevel } from '../../entities/class-level.entity';
import { QuestionBankItem } from '../../entities/question-bank-item.entity';
import { Subject } from '../../entities/subject.entity';
import { TeacherAssignment } from '../../entities/teacher-assignment.entity';
import {
  OnlineExamStatus,
  OnlineQuestionType,
} from '../enums/online-exam.enums';
import { OnlineExamAttemptsService } from './online-exam-attempts.service';
import { OnlineExamsService } from './online-exams.service';
import { normalizeTags, QuestionBankService } from './question-bank.service';
import ExcelJS from 'exceljs';
import { buildQuestionTemplate } from './question-import';
import { prepareQuestionInput, questionContentHash } from './question-input';

type RepoMock = Record<string, jest.Mock>;

describe('QuestionBankService', () => {
  let service: QuestionBankService;
  let repos: Map<unknown, RepoMock>;
  let exams: { getExamForStaffOrThrow: jest.Mock; replaceQuestions: jest.Mock };
  let attempts: { loadQuestions: jest.Mock };
  let qb: Record<string, jest.Mock>;

  const manager: CurrentUser = {
    userId: 'admin',
    schoolId: 'school-1',
    permissions: ['manage_online_exams'],
  };
  const teacher: CurrentUser = {
    userId: 'teacher-1',
    schoolId: 'school-1',
    permissions: ['author_online_exams'],
  };

  const tf = {
    type: OnlineQuestionType.TRUE_FALSE,
    prompt: 'Water boils at 100°C at sea level',
    correctOptionIds: ['true'],
    points: 1,
  };

  const repo = (overrides: RepoMock = {}): RepoMock => ({
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    exists: jest.fn().mockResolvedValue(true),
    save: jest.fn(async (v) => (Array.isArray(v) ? v : { id: 'item-1', ...v })),
    create: jest.fn((v) => v),
    update: jest.fn(),
    softDelete: jest.fn(),
    createQueryBuilder: jest.fn(() => qb),
    ...overrides,
  });

  beforeEach(() => {
    qb = {};
    for (const m of [
      'leftJoinAndSelect',
      'where',
      'andWhere',
      'orderBy',
      'skip',
      'take',
      'select',
      'limit',
      'update',
      'set',
    ]) {
      qb[m] = jest.fn(() => qb);
    }
    qb.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
    qb.getRawMany = jest.fn().mockResolvedValue([]);
    qb.execute = jest.fn();

    repos = new Map<unknown, RepoMock>([
      [
        QuestionBankItem,
        repo({
          findOne: jest.fn().mockResolvedValue({
            id: 'item-1',
            schoolId: 'school-1',
            subjectId: 'math',
            createdByUserId: 'teacher-1',
            answerKey: {},
            options: [],
            points: '1.00',
          }),
        }),
      ],
      [Subject, repo({ findOne: jest.fn().mockResolvedValue({ id: 'math' }) })],
      [ClassLevel, repo()],
      [
        TeacherAssignment,
        repo({
          find: jest.fn().mockResolvedValue([{ subject: { id: 'math' } }]),
        }),
      ],
    ]);
    const dataSource = {
      manager: {},
      getRepository: (e: unknown) => repos.get(e),
      transaction: (work: (m: unknown) => unknown) =>
        work({ getRepository: (e: unknown) => repos.get(e) }),
    };
    exams = {
      getExamForStaffOrThrow: jest.fn().mockResolvedValue({
        id: 'exam-1',
        subjectId: 'math',
        examStatus: OnlineExamStatus.DRAFT,
        sections: [
          { section: { classLevelId: 'grade-9' } },
          { section: { classLevelId: 'grade-9' } },
        ],
      }),
      replaceQuestions: jest.fn().mockResolvedValue({ id: 'exam-1' }),
    };
    attempts = { loadQuestions: jest.fn().mockResolvedValue([]) };
    service = new QuestionBankService(
      dataSource as unknown as DataSource,
      exams as unknown as OnlineExamsService,
      attempts as unknown as OnlineExamAttemptsService,
    );
  });

  it('normalises tags', () => {
    expect(normalizeTags([' Fractions ', 'fractions', 'Unit  3', ''])).toEqual([
      'fractions',
      'unit 3',
    ]);
  });

  it('fingerprints questions independently of option order and points', () => {
    const a = prepareQuestionInput(
      {
        type: OnlineQuestionType.SINGLE_CHOICE,
        prompt: 'Pick 2',
        options: [
          { id: 'x', text: '1' },
          { id: 'y', text: '2' },
        ],
        correctOptionIds: ['y'],
        points: 1,
      },
      0,
    );
    const b = prepareQuestionInput(
      {
        type: OnlineQuestionType.SINGLE_CHOICE,
        prompt: '  pick   2 ',
        options: [
          { id: 'p', text: '2' },
          { id: 'q', text: '1' },
        ],
        correctOptionIds: ['p'],
        points: 5,
      },
      0,
    );
    expect(questionContentHash(a)).toBe(questionContentHash(b));
  });

  it('keeps teachers to subjects they teach', async () => {
    await expect(
      service.create(teacher, { ...tf, subjectId: 'history' }),
    ).rejects.toMatchObject({ response: { code: AppErrorCodes.OUT_OF_SCOPE } });

    await service.create(teacher, {
      ...tf,
      subjectId: 'math',
      tags: ['Physics'],
    });
    expect(repos.get(QuestionBankItem)!.save).toHaveBeenCalledWith(
      expect.objectContaining({
        subjectId: 'math',
        tags: ['physics'],
        contentHash: expect.stringMatching(/^[a-f0-9]{64}$/),
        answerKey: { correctOptionIds: ['true'] },
      }),
    );
  });

  it('reports duplicates as DUPLICATE_QUESTION', async () => {
    repos
      .get(QuestionBankItem)!
      .save.mockRejectedValue(
        Object.assign(new Error('dup'), { code: '23505' }),
      );
    await expect(
      service.create(manager, { ...tf, subjectId: 'math' }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.DUPLICATE_QUESTION },
    });
  });

  it("stops teachers editing other teachers' questions", async () => {
    repos.get(QuestionBankItem)!.findOne.mockResolvedValue({
      id: 'item-1',
      createdByUserId: 'someone-else',
    });
    await expect(service.remove(teacher, 'item-1')).rejects.toThrow(
      'You can only change questions you added',
    );
  });

  it('returns an empty page for teachers with no subjects', async () => {
    repos.get(TeacherAssignment)!.find.mockResolvedValue([]);
    const result = await service.list(teacher, {});
    expect(result.meta.total).toBe(0);
    expect(qb.getManyAndCount).not.toHaveBeenCalled();
  });

  it('appends bank questions after the existing ones and counts usage', async () => {
    attempts.loadQuestions.mockResolvedValue([
      {
        type: OnlineQuestionType.SHORT_ANSWER,
        prompt: 'Existing',
        options: [],
        answerKey: { acceptedAnswers: ['a'] },
        points: '2.00',
      },
    ]);
    repos.get(QuestionBankItem)!.find.mockResolvedValue([
      {
        id: '11111111-1111-4111-8111-111111111111',
        subjectId: 'math',
        type: OnlineQuestionType.TRUE_FALSE,
        prompt: 'From bank',
        options: [],
        answerKey: { correctOptionIds: ['false'] },
        points: '1.00',
      },
    ]);

    await service.importIntoExam(manager, 'exam-1', {
      bankItemIds: ['11111111-1111-4111-8111-111111111111'],
    });

    const questions = exams.replaceQuestions.mock.calls[0][2].questions;
    expect(questions.map((q: { prompt: string }) => q.prompt)).toEqual([
      'Existing',
      'From bank',
    ]);
    expect(qb.execute).toHaveBeenCalled();
  });

  it('refuses to import into a published exam or from another subject', async () => {
    exams.getExamForStaffOrThrow.mockResolvedValueOnce({
      id: 'exam-1',
      subjectId: 'math',
      examStatus: OnlineExamStatus.PUBLISHED,
    });
    await expect(
      service.importIntoExam(manager, 'exam-1', { bankItemIds: ['x'] }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.ONLINE_EXAM_LOCKED },
    });

    repos
      .get(QuestionBankItem)!
      .find.mockResolvedValue([{ id: 'x', subjectId: 'history' }]);
    await expect(
      service.importIntoExam(manager, 'exam-1', { bankItemIds: ['x'] }),
    ).rejects.toThrow("Only questions from this exam's subject can be added");
  });

  it('saves exam questions to the bank, skipping ones already there', async () => {
    const stored = (prompt: string) => ({
      id: prompt,
      type: OnlineQuestionType.TRUE_FALSE,
      prompt,
      options: [
        { id: 'true', text: 'True' },
        { id: 'false', text: 'False' },
      ],
      answerKey: { correctOptionIds: ['true'] },
      points: '1.00',
    });
    attempts.loadQuestions.mockResolvedValue([stored('A'), stored('B')]);
    const existingHash = questionContentHash(
      prepareQuestionInput({ ...tf, prompt: 'A' }, 0),
    );
    repos
      .get(QuestionBankItem)!
      .find.mockResolvedValue([{ contentHash: existingHash }]);

    const result = await service.saveExamToBank(manager, 'exam-1', {});

    expect(result).toEqual({ saved: 1, duplicates: 1 });
    const saved = repos.get(QuestionBankItem)!.save.mock.calls[0][0];
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ prompt: 'B', classLevelId: 'grade-9' });
  });

  describe('Excel import', () => {
    const xlsx = async (rows: unknown[][]) => {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Questions');
      rows.forEach((r) => ws.addRow(r));
      return {
        originalname: 'questions.xlsx',
        buffer: Buffer.from(await wb.xlsx.writeBuffer()),
      };
    };
    const HEADER = [
      'Type',
      'Question',
      'Option A',
      'Option B',
      'Correct answer',
    ];

    it('previews rows with errors and duplicates without saving anything', async () => {
      const already = questionContentHash(prepareQuestionInput(tf, 0));
      repos
        .get(QuestionBankItem)!
        .find.mockResolvedValue([{ contentHash: already }]);
      const file = await xlsx([
        HEADER,
        ['True/False', tf.prompt, '', '', 'True'],
        ['Single choice', '2 + 3?', '4', '5', 'B'],
        ['Single choice', '2 + 3?', '4', '5', 'B'],
        ['Single choice', 'Broken', '4', '', 'B'],
      ]);

      const preview = await service.previewImport(teacher, 'math', file);

      expect(preview.summary).toEqual({
        total: 4,
        ready: 1,
        withErrors: 1,
        duplicates: 2,
      });
      expect(preview.rows.map((r) => [r.row, r.duplicate])).toEqual([
        [2, 'IN_BANK'],
        [3, null],
        [4, 'IN_FILE'],
        [5, null],
      ]);
      expect(preview.rows[3].errors[0]).toMatch(/at least two options/);
      expect(repos.get(QuestionBankItem)!.save).not.toHaveBeenCalled();
    });

    it('refuses non-xlsx files and subjects the teacher does not teach', async () => {
      await expect(
        service.previewImport(teacher, undefined, {
          originalname: 'questions.csv',
          buffer: Buffer.from('a,b'),
        }),
      ).rejects.toThrow(/\.xlsx/);
      await expect(
        service.previewImport(teacher, 'history', await xlsx([HEADER])),
      ).rejects.toMatchObject({
        response: { code: AppErrorCodes.OUT_OF_SCOPE },
      });
    });

    it('turns the template into a clean preview', async () => {
      const preview = await service.previewImport(manager, 'math', {
        originalname: 'question-bank-template.xlsx',
        buffer: await buildQuestionTemplate(),
      });
      expect(preview.summary).toMatchObject({
        total: 5,
        ready: 5,
        withErrors: 0,
      });
    });

    it('saves reviewed questions in one go, skipping duplicates', async () => {
      const already = questionContentHash(prepareQuestionInput(tf, 0));
      repos
        .get(QuestionBankItem)!
        .find.mockResolvedValue([{ contentHash: already }]);
      const choice = {
        type: OnlineQuestionType.SINGLE_CHOICE,
        prompt: '2 + 3?',
        options: [
          { id: 'a', text: '4' },
          { id: 'b', text: '5' },
        ],
        correctOptionIds: ['b'],
        points: 2,
        difficulty: 'EASY' as never,
        tags: ['Addition '],
      };

      const result = await service.importQuestions(teacher, {
        subjectId: 'math',
        classLevelId: 'grade-5',
        questions: [tf, choice, choice],
      });

      expect(result).toEqual({ saved: 1, duplicates: 2 });
      const saved = repos.get(QuestionBankItem)!.save.mock.calls[0][0];
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({
        subjectId: 'math',
        classLevelId: 'grade-5',
        prompt: '2 + 3?',
        difficulty: 'EASY',
        tags: ['addition'],
        createdByUserId: 'teacher-1',
      });
    });
  });
});
