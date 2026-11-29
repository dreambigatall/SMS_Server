import { createHash } from 'crypto';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import { AppBadRequestException } from '../../../../common/errors/app-exceptions';
import type {
  QuestionAnswerKey,
  QuestionOption,
} from '../../entities/online-exam-question.entity';
import type { OnlineExamQuestionDto } from '../dto/online-exam.dto';
import {
  OnlineQuestionType,
  TRUE_FALSE_OPTIONS,
} from '../enums/online-exam.enums';
import { roundPoints } from './online-exam-grading';

export type PreparedQuestion = {
  type: OnlineQuestionType;
  prompt: string;
  options: QuestionOption[];
  answerKey: QuestionAnswerKey;
  points: number;
  explanation: string | null;
};

/**
 * Validates and normalises one question. Shared by exam questions and the
 * question bank so both accept exactly the same shapes.
 */
export function prepareQuestionInput(
  q: OnlineExamQuestionDto,
  index: number,
  label = `Question ${index + 1}`,
): PreparedQuestion {
  const fail = (msg: string) =>
    new AppBadRequestException(
      `${label}: ${msg}`,
      AppErrorCodes.VALIDATION_ERROR,
      { index },
    );

  let options: QuestionOption[] = [];
  const answerKey: QuestionAnswerKey = {};

  if (q.type === OnlineQuestionType.TRUE_FALSE) {
    options = TRUE_FALSE_OPTIONS.map((o) => ({ ...o }));
  } else if (
    q.type === OnlineQuestionType.SINGLE_CHOICE ||
    q.type === OnlineQuestionType.MULTIPLE_CHOICE
  ) {
    options = (q.options ?? []).map((o) => ({
      id: o.id,
      text: o.text.trim(),
    }));
    if (options.length < 2) throw fail('add at least two options');
    if (new Set(options.map((o) => o.id)).size !== options.length) {
      throw fail('option ids must be unique');
    }
    if (options.some((o) => !o.text)) throw fail('options cannot be empty');
  }

  if (q.type === OnlineQuestionType.SHORT_ANSWER) {
    answerKey.acceptedAnswers = [
      ...new Set(
        (q.acceptedAnswers ?? []).map((a) => a.trim()).filter(Boolean),
      ),
    ];
  } else {
    const ids = new Set(options.map((o) => o.id));
    const correct = [...new Set(q.correctOptionIds ?? [])];
    if (!correct.length) throw fail('mark the correct answer');
    if (correct.some((id) => !ids.has(id))) {
      throw fail('the correct answer must be one of the options');
    }
    if (q.type !== OnlineQuestionType.MULTIPLE_CHOICE && correct.length !== 1) {
      throw fail('exactly one option must be correct');
    }
    answerKey.correctOptionIds = correct;
  }

  return {
    type: q.type,
    prompt: q.prompt.trim(),
    options,
    answerKey,
    points: roundPoints(q.points),
    explanation: q.explanation?.trim() || null,
  };
}

/**
 * Fingerprint of what a question asks and accepts (not its points), used to
 * avoid saving the same question to the bank twice.
 */
export function questionContentHash(q: PreparedQuestion): string {
  const normalise = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase();
  const correct = new Set(q.answerKey.correctOptionIds ?? []);
  const fingerprint = {
    type: q.type,
    prompt: normalise(q.prompt),
    options: q.options
      .map((o) => `${correct.has(o.id) ? '*' : ''}${normalise(o.text)}`)
      .sort(),
    accepted: (q.answerKey.acceptedAnswers ?? []).map(normalise).sort(),
  };
  return createHash('sha256').update(JSON.stringify(fingerprint)).digest('hex');
}

/** Turns a stored question back into the DTO shape `prepareQuestionInput` takes. */
export function toQuestionDto(q: {
  type: OnlineQuestionType;
  prompt: string;
  options: QuestionOption[];
  answerKey: QuestionAnswerKey;
  points: string | number;
  explanation?: string | null;
}): OnlineExamQuestionDto {
  return {
    type: q.type,
    prompt: q.prompt,
    options: q.type === OnlineQuestionType.TRUE_FALSE ? undefined : q.options,
    correctOptionIds: q.answerKey.correctOptionIds ?? [],
    acceptedAnswers: q.answerKey.acceptedAnswers ?? [],
    points: Number(q.points),
    explanation: q.explanation ?? undefined,
  };
}
