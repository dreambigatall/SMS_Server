import type { AttemptAnswerValue } from '../../entities/exam-attempt-answer.entity';
import type {
  QuestionAnswerKey,
  QuestionOption,
} from '../../entities/online-exam-question.entity';
import { OnlineQuestionType } from '../enums/online-exam.enums';

export type GradableQuestion = {
  type: OnlineQuestionType;
  points: number;
  options: QuestionOption[];
  answerKey: QuestionAnswerKey;
};

/** `null` fields mean "needs a teacher to grade it". */
export type GradeResult = {
  isCorrect: boolean | null;
  awardedPoints: number | null;
};

export function normalizeShortAnswer(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Grades one answer. Partial credit is not given for multiple choice. */
export function gradeAnswer(
  question: GradableQuestion,
  answer: AttemptAnswerValue | null | undefined,
): GradeResult {
  const correct = question.answerKey.correctOptionIds ?? [];

  switch (question.type) {
    case OnlineQuestionType.SINGLE_CHOICE:
    case OnlineQuestionType.TRUE_FALSE: {
      const ok = !!answer?.optionId && correct.includes(answer.optionId);
      return { isCorrect: ok, awardedPoints: ok ? question.points : 0 };
    }
    case OnlineQuestionType.MULTIPLE_CHOICE: {
      const chosen = new Set(answer?.optionIds ?? []);
      const ok =
        chosen.size === correct.length && correct.every((id) => chosen.has(id));
      return { isCorrect: ok, awardedPoints: ok ? question.points : 0 };
    }
    case OnlineQuestionType.SHORT_ANSWER: {
      const accepted = (question.answerKey.acceptedAnswers ?? []).map(
        normalizeShortAnswer,
      );
      const text = answer?.text ? normalizeShortAnswer(answer.text) : '';
      if (!text) return { isCorrect: false, awardedPoints: 0 };
      if (!accepted.length) return { isCorrect: null, awardedPoints: null };
      const ok = accepted.includes(text);
      return { isCorrect: ok, awardedPoints: ok ? question.points : 0 };
    }
    default:
      return { isCorrect: null, awardedPoints: null };
  }
}

/**
 * Checks that a submitted answer has the right shape for its question and
 * only references real options. Returns an error message or null.
 */
export function validateAnswerShape(
  question: Pick<GradableQuestion, 'type' | 'options'>,
  answer: AttemptAnswerValue,
): string | null {
  const optionIds = new Set(question.options.map((o) => o.id));
  switch (question.type) {
    case OnlineQuestionType.SINGLE_CHOICE:
    case OnlineQuestionType.TRUE_FALSE:
      if (answer.optionId === undefined) return 'optionId is required';
      if (!optionIds.has(answer.optionId)) return 'Unknown option';
      return null;
    case OnlineQuestionType.MULTIPLE_CHOICE: {
      if (!Array.isArray(answer.optionIds)) return 'optionIds is required';
      if (new Set(answer.optionIds).size !== answer.optionIds.length) {
        return 'Duplicate options';
      }
      if (answer.optionIds.some((id) => !optionIds.has(id))) {
        return 'Unknown option';
      }
      return null;
    }
    case OnlineQuestionType.SHORT_ANSWER:
      if (typeof answer.text !== 'string') return 'text is required';
      if (answer.text.length > 2000) return 'Answer is too long';
      return null;
    default:
      return 'Unsupported question type';
  }
}

/** Small deterministic PRNG so an attempt always sees the same order. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function roundPoints(value: number): number {
  return Math.round(value * 100) / 100;
}
