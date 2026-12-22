import ExcelJS from 'exceljs';
import { OnlineQuestionType } from '../enums/online-exam.enums';
import {
  IMPORT_MAX_QUESTIONS,
  QuestionImportError,
  buildQuestionTemplate,
  parseImportRow,
  parseQuestionWorkbook,
} from './question-import';
import { prepareQuestionInput } from './question-input';

async function workbookWith(rows: unknown[][]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Sheet1');
  rows.forEach((r) => ws.addRow(r));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const HEADER = [
  'Type',
  'Question',
  'Option A',
  'Option B',
  'Option C',
  'Option D',
  'Correct answer',
  'Points',
];

describe('question import', () => {
  const row = (values: Record<string, string>) =>
    parseImportRow(2, (col) => values[col] ?? '');

  it('reads the downloaded template back as valid questions', async () => {
    const rows = await parseQuestionWorkbook(await buildQuestionTemplate());
    expect(rows).toHaveLength(5);
    expect(rows.flatMap((r) => r.errors)).toEqual([]);
    // Every example also passes the question form's own checks.
    rows.forEach((r, i) =>
      expect(() => prepareQuestionInput(r.question!, i)).not.toThrow(),
    );
    expect(rows.map((r) => r.question!.type)).toEqual([
      OnlineQuestionType.SINGLE_CHOICE,
      OnlineQuestionType.MULTIPLE_CHOICE,
      OnlineQuestionType.TRUE_FALSE,
      OnlineQuestionType.SHORT_ANSWER,
      OnlineQuestionType.SHORT_ANSWER,
    ]);
    expect(rows[1].question).toMatchObject({ correctOptionIds: ['b', 'c'] });
    expect(rows[3].question).toMatchObject({
      acceptedAnswers: ['Addis Ababa', 'Addis Abeba'],
    });
    expect(rows[4].question).toMatchObject({ acceptedAnswers: [] });
  });

  it('maps letters, option text and loose type names', () => {
    expect(
      row({
        type: 'mcq',
        prompt: 'Pick 56',
        optionA: '54',
        optionB: '56',
        correct: '56',
      }).question,
    ).toMatchObject({
      type: OnlineQuestionType.SINGLE_CHOICE,
      options: [
        { id: 'a', text: '54' },
        { id: 'b', text: '56' },
      ],
      correctOptionIds: ['b'],
      points: 1,
    });
    expect(
      row({ type: 'TRUE_FALSE', prompt: 'Sky is blue', correct: 'TRUE' })
        .question,
    ).toMatchObject({ correctOptionIds: ['true'], options: undefined });
  });

  it('reports every problem on a row instead of guessing', () => {
    const result = row({
      type: 'Essay',
      prompt: '',
      points: 'lots',
      difficulty: 'tricky',
    });
    expect(result.question).toBeNull();
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Type "Essay"'),
        'Question is empty',
        'Points must be a number from 0.5 to 1000',
        'Difficulty must be Easy, Medium or Hard',
      ]),
    );
    expect(
      row({
        type: 'Single choice',
        prompt: 'Q',
        optionA: 'x',
        optionB: 'y',
        correct: 'A, B',
      }).errors,
    ).toEqual([expect.stringContaining('more than one correct answer')]);
    expect(
      row({ type: 'Single choice', prompt: 'Q', optionA: 'x', correct: 'Z' })
        .errors,
    ).toEqual([
      'Add at least two options (Option A, Option B…)',
      `Correct answer "Z" doesn't match an option`,
    ]);
  });

  it('finds the header below a title row and skips blank rows', async () => {
    const rows = await parseQuestionWorkbook(
      await workbookWith([
        ['Grade 5 maths — term 1'],
        HEADER,
        ['True/False', '2 + 2 = 4', '', '', '', '', 'True', 1],
        [],
        ['Short answer', 'Capital of France?', '', '', '', '', 'Paris', 2],
      ]),
    );
    expect(rows.map((r) => r.row)).toEqual([3, 5]);
    expect(rows.every((r) => r.question)).toBe(true);
  });

  it('rejects files that are not workbooks, have no header or are too big', async () => {
    await expect(
      parseQuestionWorkbook(Buffer.from('not a zip')),
    ).rejects.toBeInstanceOf(QuestionImportError);
    await expect(
      parseQuestionWorkbook(await workbookWith([['Name', 'Score']])),
    ).rejects.toThrow(/header row/);
    await expect(
      parseQuestionWorkbook(
        await workbookWith([
          HEADER,
          ...Array.from({ length: IMPORT_MAX_QUESTIONS + 1 }, (_, i) => [
            'True/False',
            `Statement ${i}`,
            '',
            '',
            '',
            '',
            'True',
          ]),
        ]),
      ),
    ).rejects.toThrow(/up to 200 questions/);
  });
});
