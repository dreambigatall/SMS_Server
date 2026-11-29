import { OnlineQuestionType } from '../enums/online-exam.enums';
import {
  gradeAnswer,
  seededShuffle,
  validateAnswerShape,
} from './online-exam-grading';

const options = [
  { id: 'a', text: 'A' },
  { id: 'b', text: 'B' },
  { id: 'c', text: 'C' },
];

describe('online exam grading', () => {
  it('grades single choice', () => {
    const q = {
      type: OnlineQuestionType.SINGLE_CHOICE,
      points: 2,
      options,
      answerKey: { correctOptionIds: ['b'] },
    };
    expect(gradeAnswer(q, { optionId: 'b' })).toEqual({
      isCorrect: true,
      awardedPoints: 2,
    });
    expect(gradeAnswer(q, { optionId: 'a' })).toEqual({
      isCorrect: false,
      awardedPoints: 0,
    });
    expect(gradeAnswer(q, null)).toEqual({
      isCorrect: false,
      awardedPoints: 0,
    });
  });

  it('requires the exact set for multiple choice (no partial credit)', () => {
    const q = {
      type: OnlineQuestionType.MULTIPLE_CHOICE,
      points: 3,
      options,
      answerKey: { correctOptionIds: ['a', 'c'] },
    };
    expect(gradeAnswer(q, { optionIds: ['c', 'a'] }).awardedPoints).toBe(3);
    expect(gradeAnswer(q, { optionIds: ['a'] }).awardedPoints).toBe(0);
    expect(gradeAnswer(q, { optionIds: ['a', 'b', 'c'] }).awardedPoints).toBe(
      0,
    );
  });

  it('matches short answers case- and whitespace-insensitively', () => {
    const q = {
      type: OnlineQuestionType.SHORT_ANSWER,
      points: 1,
      options: [],
      answerKey: { acceptedAnswers: ['Addis Ababa'] },
    };
    expect(gradeAnswer(q, { text: '  addis   ababa ' }).isCorrect).toBe(true);
    expect(gradeAnswer(q, { text: 'Nairobi' }).isCorrect).toBe(false);
  });

  it('leaves short answers without an answer key for manual grading', () => {
    const q = {
      type: OnlineQuestionType.SHORT_ANSWER,
      points: 5,
      options: [],
      answerKey: { acceptedAnswers: [] },
    };
    expect(gradeAnswer(q, { text: 'An essay' })).toEqual({
      isCorrect: null,
      awardedPoints: null,
    });
    // Blank answers are simply zero, no teacher needed.
    expect(gradeAnswer(q, { text: '   ' })).toEqual({
      isCorrect: false,
      awardedPoints: 0,
    });
  });

  it('validates answer shapes against the question options', () => {
    const single = { type: OnlineQuestionType.SINGLE_CHOICE, options };
    expect(validateAnswerShape(single, { optionId: 'a' })).toBeNull();
    expect(validateAnswerShape(single, { optionId: 'zzz' })).toBe(
      'Unknown option',
    );
    const multi = { type: OnlineQuestionType.MULTIPLE_CHOICE, options };
    expect(validateAnswerShape(multi, { optionIds: ['a', 'a'] })).toBe(
      'Duplicate options',
    );
    expect(validateAnswerShape(multi, { optionIds: [] })).toBeNull();
    const short = { type: OnlineQuestionType.SHORT_ANSWER, options: [] };
    expect(validateAnswerShape(short, { text: 'x'.repeat(2001) })).toBe(
      'Answer is too long',
    );
  });

  it('shuffles deterministically per seed without losing items', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const a = seededShuffle(items, 42);
    expect(seededShuffle(items, 42)).toEqual(a);
    expect(seededShuffle(items, 43)).not.toEqual(a);
    expect([...a].sort((x, y) => x - y)).toEqual(items);
    expect(items[0]).toBe(0); // input not mutated
  });
});
