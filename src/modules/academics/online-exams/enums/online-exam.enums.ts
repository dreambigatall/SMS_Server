export enum OnlineExamStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  CLOSED = 'CLOSED',
  ARCHIVED = 'ARCHIVED',
}

export enum OnlineQuestionType {
  SINGLE_CHOICE = 'SINGLE_CHOICE',
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  TRUE_FALSE = 'TRUE_FALSE',
  SHORT_ANSWER = 'SHORT_ANSWER',
}

/** When students may see their score and per-question results. */
export enum ResultsVisibility {
  HIDDEN = 'HIDDEN',
  AFTER_SUBMIT = 'AFTER_SUBMIT',
  AFTER_CLOSE = 'AFTER_CLOSE',
}

export enum ExamAttemptStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  SUBMITTED = 'SUBMITTED',
  AUTO_SUBMITTED = 'AUTO_SUBMITTED',
  VOIDED = 'VOIDED',
}

export enum AttemptGradingStatus {
  PENDING = 'PENDING',
  NEEDS_MANUAL = 'NEEDS_MANUAL',
  GRADED = 'GRADED',
}

export enum ExamAttemptEventType {
  STARTED = 'STARTED',
  RESUMED = 'RESUMED',
  SUBMITTED = 'SUBMITTED',
  AUTO_SUBMITTED = 'AUTO_SUBMITTED',
  LATE_ANSWER_REJECTED = 'LATE_ANSWER_REJECTED',
  MANUALLY_GRADED = 'MANUALLY_GRADED',
  SEB_CHECK_FAILED = 'SEB_CHECK_FAILED',
  TIME_EXTENDED = 'TIME_EXTENDED',
  // Reported by the exam client:
  FOCUS_LOST = 'FOCUS_LOST',
  FOCUS_RETURNED = 'FOCUS_RETURNED',
  FULLSCREEN_EXIT = 'FULLSCREEN_EXIT',
  COPY_PASTE_BLOCKED = 'COPY_PASTE_BLOCKED',
  RECONNECTED = 'RECONNECTED',
}

export const CLIENT_REPORTABLE_EVENTS = [
  ExamAttemptEventType.FOCUS_LOST,
  ExamAttemptEventType.FOCUS_RETURNED,
  ExamAttemptEventType.FULLSCREEN_EXIT,
  ExamAttemptEventType.COPY_PASTE_BLOCKED,
  ExamAttemptEventType.RECONNECTED,
] as const;

/** Where online exam scores are copied to. */
export enum ScoreTargetType {
  /** A gradebook assessment (quiz) per section, created on first push. */
  ASSESSMENT = 'ASSESSMENT',
  /** An existing formal exam period; scores are scaled to its max score. */
  EXAM_PERIOD = 'EXAM_PERIOD',
}

/** Which attempt counts when a student sat the exam more than once. */
export enum AttemptPolicy {
  BEST = 'BEST',
  LATEST = 'LATEST',
}

export const TRUE_FALSE_OPTIONS = [
  { id: 'true', text: 'True' },
  { id: 'false', text: 'False' },
];
