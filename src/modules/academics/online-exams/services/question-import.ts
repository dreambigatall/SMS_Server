import ExcelJS from 'exceljs';
import { QuestionDifficulty } from '../../entities/question-bank-item.entity';
import type { OnlineExamQuestionDto } from '../dto/online-exam.dto';
import { OnlineQuestionType } from '../enums/online-exam.enums';

/**
 * Excel import for the question bank.
 *
 * One row per question on the first worksheet, columns found by their header
 * (order doesn't matter, extra columns are ignored):
 *
 *   Type | Question | Option A … Option F | Correct answer | Points |
 *   Explanation | Difficulty | Tags
 *
 * Nothing here touches the database: rows are parsed into the same DTO the
 * question form sends, and the service validates and saves them only after
 * the teacher has reviewed the preview.
 */

export const IMPORT_MAX_FILE_BYTES = 2 * 1024 * 1024;
export const IMPORT_MAX_QUESTIONS = 200;
/** Rows we look at, including blanks, before giving up on a sheet. */
const MAX_SCANNED_ROWS = 1000;
const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export type ImportedQuestion = OnlineExamQuestionDto & {
  difficulty?: QuestionDifficulty;
  tags?: string[];
};

export type ImportRow = {
  /** Spreadsheet row number, as the teacher sees it in Excel. */
  row: number;
  question: ImportedQuestion | null;
  errors: string[];
};

export class QuestionImportError extends Error {}

// ------------------------------------------------------------------ headers

type Column =
  | 'type'
  | 'prompt'
  | 'correct'
  | 'points'
  | 'explanation'
  | 'difficulty'
  | 'tags'
  | `option${(typeof OPTION_LETTERS)[number]}`;

const HEADER_ALIASES: Record<string, Column> = {
  type: 'type',
  'question type': 'type',
  question: 'prompt',
  'question text': 'prompt',
  prompt: 'prompt',
  'correct answer': 'correct',
  'correct answers': 'correct',
  answer: 'correct',
  answers: 'correct',
  correct: 'correct',
  points: 'points',
  marks: 'points',
  mark: 'points',
  score: 'points',
  explanation: 'explanation',
  difficulty: 'difficulty',
  tags: 'tags',
  tag: 'tags',
  topic: 'tags',
  topics: 'tags',
};
for (const letter of OPTION_LETTERS) {
  const key = `option${letter}` as Column;
  HEADER_ALIASES[`option ${letter.toLowerCase()}`] = key;
  HEADER_ALIASES[`choice ${letter.toLowerCase()}`] = key;
  HEADER_ALIASES[letter.toLowerCase()] = key;
}

function normaliseHeader(text: string) {
  return text
    .toLowerCase()
    .replace(/[*:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// ------------------------------------------------------------------- values

const TYPE_ALIASES: Record<string, OnlineQuestionType> = {
  'single choice': OnlineQuestionType.SINGLE_CHOICE,
  single: OnlineQuestionType.SINGLE_CHOICE,
  'multiple choice (one answer)': OnlineQuestionType.SINGLE_CHOICE,
  mcq: OnlineQuestionType.SINGLE_CHOICE,
  'multiple choice': OnlineQuestionType.MULTIPLE_CHOICE,
  'multiple answers': OnlineQuestionType.MULTIPLE_CHOICE,
  multi: OnlineQuestionType.MULTIPLE_CHOICE,
  multiple: OnlineQuestionType.MULTIPLE_CHOICE,
  'true/false': OnlineQuestionType.TRUE_FALSE,
  'true false': OnlineQuestionType.TRUE_FALSE,
  'true or false': OnlineQuestionType.TRUE_FALSE,
  tf: OnlineQuestionType.TRUE_FALSE,
  'short answer': OnlineQuestionType.SHORT_ANSWER,
  short: OnlineQuestionType.SHORT_ANSWER,
  'fill in the blank': OnlineQuestionType.SHORT_ANSWER,
};
for (const t of Object.values(OnlineQuestionType)) {
  TYPE_ALIASES[t.toLowerCase().replace(/_/g, ' ')] = t;
}

/** Labels used in the template; also the first alias of each type. */
export const TYPE_LABELS: Record<OnlineQuestionType, string> = {
  [OnlineQuestionType.SINGLE_CHOICE]: 'Single choice',
  [OnlineQuestionType.MULTIPLE_CHOICE]: 'Multiple choice',
  [OnlineQuestionType.TRUE_FALSE]: 'True/False',
  [OnlineQuestionType.SHORT_ANSWER]: 'Short answer',
};

const TRUE_WORDS = new Set(['true', 't', 'yes', 'y', 'correct']);
const FALSE_WORDS = new Set(['false', 'f', 'no', 'n', 'incorrect']);

/** The text a cell shows, whatever kind of value Excel stored. */
export function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText
        .map((part) => part.text)
        .join('')
        .trim();
    }
    if ('result' in value) {
      return cellText(value.result);
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text.trim();
    }
    if ('error' in value) return '';
  }
  return '';
}

function splitList(text: string, separators: RegExp) {
  return text
    .split(separators)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ------------------------------------------------------------------ parsing

/** Parses one data row. Returns the question, or the reasons it can't be used. */
export function parseImportRow(
  row: number,
  get: (column: Column) => string,
): ImportRow {
  const errors: string[] = [];
  const typeText = get('type');
  const prompt = get('prompt');

  const type = TYPE_ALIASES[normaliseHeader(typeText.replace(/_/g, ' '))];
  if (!typeText) errors.push('Type is empty');
  else if (!type) {
    errors.push(
      `Type "${typeText}" is not one of: ${Object.values(TYPE_LABELS).join(', ')}`,
    );
  }
  if (!prompt) errors.push('Question is empty');
  if (prompt.length > 5000)
    errors.push('Question is longer than 5000 characters');

  const options = OPTION_LETTERS.map((letter) => ({
    id: letter.toLowerCase(),
    letter,
    text: get(`option${letter}`),
  })).filter((o) => o.text);
  if (options.some((o) => o.text.length > 1000)) {
    errors.push('An option is longer than 1000 characters');
  }

  const correctText = get('correct');
  let correctOptionIds: string[] = [];
  let acceptedAnswers: string[] = [];

  if (type === OnlineQuestionType.TRUE_FALSE) {
    const word = correctText.toLowerCase();
    if (TRUE_WORDS.has(word)) correctOptionIds = ['true'];
    else if (FALSE_WORDS.has(word)) correctOptionIds = ['false'];
    else errors.push('Correct answer must be True or False');
  } else if (
    type === OnlineQuestionType.SINGLE_CHOICE ||
    type === OnlineQuestionType.MULTIPLE_CHOICE
  ) {
    if (options.length < 2)
      errors.push('Add at least two options (Option A, Option B…)');
    if (!correctText) {
      errors.push('Correct answer is empty (use the option letter, e.g. B)');
    } else {
      // Letters ("B", "A, C") or, failing that, the exact text of an option.
      const parts = splitList(correctText, /[,;]+|\s+and\s+/i);
      for (const part of parts) {
        const byLetter = options.find(
          (o) => o.letter === part.toUpperCase().replace(/[^A-Z]/g, ''),
        );
        const byText = options.find(
          (o) => o.text.toLowerCase() === part.toLowerCase(),
        );
        const match = (part.length <= 3 && byLetter) || byText || byLetter;
        if (match) correctOptionIds.push(match.id);
        else errors.push(`Correct answer "${part}" doesn't match an option`);
      }
      correctOptionIds = [...new Set(correctOptionIds)];
      if (
        type === OnlineQuestionType.SINGLE_CHOICE &&
        correctOptionIds.length > 1
      ) {
        errors.push(
          'Single choice has more than one correct answer (use Multiple choice)',
        );
      }
    }
  } else if (type === OnlineQuestionType.SHORT_ANSWER) {
    // Several accepted answers are separated with |. Empty = marked by hand.
    acceptedAnswers = splitList(correctText, /\|/).slice(0, 20);
    if (acceptedAnswers.some((a) => a.length > 500)) {
      errors.push('An accepted answer is longer than 500 characters');
    }
  }

  const pointsText = get('points');
  let points = 1;
  if (pointsText) {
    const n = Number(pointsText.replace(',', '.'));
    if (!Number.isFinite(n) || n < 0.5 || n > 1000) {
      errors.push('Points must be a number from 0.5 to 1000');
    } else {
      points = Math.round(n * 100) / 100;
    }
  }

  const difficultyText = get('difficulty').toUpperCase();
  let difficulty: QuestionDifficulty | undefined;
  if (difficultyText) {
    difficulty = (Object.values(QuestionDifficulty) as string[]).includes(
      difficultyText,
    )
      ? (difficultyText as QuestionDifficulty)
      : undefined;
    if (!difficulty) errors.push('Difficulty must be Easy, Medium or Hard');
  }

  const explanation = get('explanation');
  if (explanation.length > 5000) {
    errors.push('Explanation is longer than 5000 characters');
  }
  const tags = splitList(get('tags'), /[,;]+/)
    .map((t) => t.slice(0, 40))
    .slice(0, 10);

  if (errors.length || !type) return { row, question: null, errors };
  return {
    row,
    errors,
    question: {
      type,
      prompt,
      options:
        type === OnlineQuestionType.SINGLE_CHOICE ||
        type === OnlineQuestionType.MULTIPLE_CHOICE
          ? options.map(({ id, text }) => ({ id, text }))
          : undefined,
      correctOptionIds,
      acceptedAnswers,
      points,
      explanation: explanation || undefined,
      difficulty,
      tags,
    },
  };
}

/**
 * Reads the first worksheet of an .xlsx file. Throws QuestionImportError for
 * problems with the file as a whole (not a workbook, no header row, too many
 * questions); problems with single rows come back on the row.
 */
export async function parseQuestionWorkbook(
  buffer: Buffer,
): Promise<ImportRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(
      buffer as unknown as Parameters<typeof workbook.xlsx.load>[0],
    );
  } catch {
    throw new QuestionImportError(
      'This file could not be read. Save it as an Excel workbook (.xlsx) and try again.',
    );
  }
  const sheet = workbook.worksheets.find((ws) => ws.state === 'visible');
  if (!sheet) throw new QuestionImportError('The workbook has no worksheets.');

  // The header is the first row (within the first 10) that names a Question
  // column, so a title row above it is fine.
  let headerRow = 0;
  const columns = new Map<Column, number>();
  for (let r = 1; r <= Math.min(10, sheet.rowCount); r++) {
    const found = new Map<Column, number>();
    sheet.getRow(r).eachCell((cell, col) => {
      const key = HEADER_ALIASES[normaliseHeader(cellText(cell.value))];
      if (key && !found.has(key)) found.set(key, col);
    });
    if (found.has('prompt') && found.has('type')) {
      headerRow = r;
      found.forEach((col, key) => columns.set(key, col));
      break;
    }
  }
  if (!headerRow) {
    throw new QuestionImportError(
      'Could not find the header row. The first sheet needs "Type" and "Question" columns; download the template to start from.',
    );
  }

  const rows: ImportRow[] = [];
  const last = Math.min(sheet.rowCount, headerRow + MAX_SCANNED_ROWS);
  for (let r = headerRow + 1; r <= last; r++) {
    const row = sheet.getRow(r);
    const get = (column: Column) => {
      const col = columns.get(column);
      return col ? cellText(row.getCell(col).value) : '';
    };
    const blank = [...columns.keys()].every((c) => !get(c));
    if (blank) continue;
    rows.push(parseImportRow(r, get));
    if (rows.length > IMPORT_MAX_QUESTIONS) {
      throw new QuestionImportError(
        `A file can hold up to ${IMPORT_MAX_QUESTIONS} questions. Split it into smaller files.`,
      );
    }
  }
  if (!rows.length) {
    throw new QuestionImportError(
      'The sheet has a header but no questions under it.',
    );
  }
  return rows;
}

// ----------------------------------------------------------------- template

/** The downloadable template: a Questions sheet with examples, plus help. */
export async function buildQuestionTemplate(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'SchoolHub';
  const sheet = workbook.addWorksheet('Questions', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = [
    { header: 'Type', key: 'type', width: 18 },
    { header: 'Question', key: 'prompt', width: 50 },
    ...OPTION_LETTERS.map((l) => ({
      header: `Option ${l}`,
      key: `option${l}`,
      width: 18,
    })),
    { header: 'Correct answer', key: 'correct', width: 18 },
    { header: 'Points', key: 'points', width: 9 },
    { header: 'Explanation', key: 'explanation', width: 36 },
    { header: 'Difficulty', key: 'difficulty', width: 12 },
    { header: 'Tags', key: 'tags', width: 20 },
  ];
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF2C5EAD' },
  };
  header.alignment = { vertical: 'middle' };
  header.height = 22;

  sheet.addRows([
    {
      type: TYPE_LABELS.SINGLE_CHOICE,
      prompt: 'What is 7 × 8?',
      optionA: '54',
      optionB: '56',
      optionC: '64',
      optionD: '48',
      correct: 'B',
      points: 2,
      explanation: '7 × 8 = 56',
      difficulty: 'Easy',
      tags: 'multiplication',
    },
    {
      type: TYPE_LABELS.MULTIPLE_CHOICE,
      prompt: 'Which of these numbers are even?',
      optionA: '3',
      optionB: '4',
      optionC: '10',
      optionD: '15',
      correct: 'B, C',
      points: 2,
      difficulty: 'Medium',
      tags: 'number sense',
    },
    {
      type: TYPE_LABELS.TRUE_FALSE,
      prompt: 'A triangle has four sides.',
      correct: 'False',
      points: 1,
      difficulty: 'Easy',
      tags: 'shapes',
    },
    {
      type: TYPE_LABELS.SHORT_ANSWER,
      prompt: 'What is the capital city of Ethiopia?',
      correct: 'Addis Ababa | Addis Abeba',
      points: 1,
      tags: 'geography',
    },
    {
      type: TYPE_LABELS.SHORT_ANSWER,
      prompt: 'In one or two sentences, explain what a fraction is.',
      points: 3,
      explanation: 'Leave Correct answer empty to mark it by hand.',
      difficulty: 'Hard',
      tags: 'fractions',
    },
  ]);
  sheet.getColumn('prompt').alignment = { wrapText: true, vertical: 'top' };
  sheet.getColumn('explanation').alignment = {
    wrapText: true,
    vertical: 'top',
  };

  // Drop-downs for the columns with fixed values.
  const typeList = `"${Object.values(TYPE_LABELS).join(',')}"`;
  for (let r = 2; r <= IMPORT_MAX_QUESTIONS + 1; r++) {
    sheet.getCell(`A${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: [typeList],
      showErrorMessage: true,
      errorTitle: 'Question type',
      error: 'Choose a type from the list.',
    };
    // Columns: A Type, B Question, C–H Options, I Correct, J Points,
    // K Explanation, L Difficulty, M Tags.
    sheet.getCell(`L${r}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"Easy,Medium,Hard"'],
    };
  }

  const help = workbook.addWorksheet('How to fill this in');
  help.columns = [
    { header: 'Column', key: 'col', width: 18 },
    { header: 'What to write', key: 'what', width: 90 },
  ];
  help.getRow(1).font = { bold: true };
  help.addRows([
    {
      col: 'Type',
      what: 'Single choice, Multiple choice, True/False or Short answer.',
    },
    { col: 'Question', what: 'The question students see. Required.' },
    {
      col: 'Option A – F',
      what: 'Answer choices for Single and Multiple choice (at least two). Leave empty for True/False and Short answer.',
    },
    {
      col: 'Correct answer',
      what: 'Single choice: one letter, e.g. B. Multiple choice: letters separated by commas, e.g. B, C. True/False: True or False. Short answer: accepted answers separated by | (leave empty to mark by hand).',
    },
    { col: 'Points', what: 'From 0.5 to 1000. Empty means 1.' },
    {
      col: 'Explanation',
      what: 'Optional. Shown to students with their results.',
    },
    { col: 'Difficulty', what: 'Optional: Easy, Medium or Hard.' },
    { col: 'Tags', what: 'Optional topics, separated by commas (up to 10).' },
    {
      col: 'Limits',
      what: `Up to ${IMPORT_MAX_QUESTIONS} questions per file. Only the first sheet is read. Delete the example rows before uploading.`,
    },
  ]);
  help.getColumn('what').alignment = { wrapText: true, vertical: 'top' };

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
