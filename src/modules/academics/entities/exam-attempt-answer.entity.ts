import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { ExamAttempt } from './exam-attempt.entity';
import { OnlineExamQuestion } from './online-exam-question.entity';

/**
 * Student response. Shape depends on the question type:
 * single choice / true-false `{ optionId }`, multiple choice `{ optionIds }`,
 * short answer `{ text }`.
 */
export type AttemptAnswerValue = {
  optionId?: string;
  optionIds?: string[];
  text?: string;
};

@Entity({ name: 'exam_attempt_answers' })
@Index(
  'IDX_exam_attempt_answers_attempt_question',
  ['attemptId', 'questionId'],
  {
    unique: true,
  },
)
export class ExamAttemptAnswer extends BaseEntity {
  @Column({ type: 'uuid' })
  attemptId!: string;

  @ManyToOne(() => ExamAttempt, (attempt) => attempt.answers, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'attemptId' })
  attempt!: ExamAttempt;

  @Column({ type: 'uuid' })
  questionId!: string;

  @ManyToOne(() => OnlineExamQuestion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'questionId' })
  question!: OnlineExamQuestion;

  @Column({ type: 'jsonb' })
  answer!: AttemptAnswerValue;

  @Column({ type: 'timestamptz' })
  savedAt!: Date;

  /** null until graded; stays null for answers awaiting manual grading. */
  @Column({ type: 'boolean', nullable: true })
  isCorrect?: boolean | null;

  @Column({ type: 'numeric', precision: 6, scale: 2, nullable: true })
  awardedPoints?: string | null;

  @Column({ type: 'uuid', nullable: true })
  gradedById?: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  gradedAt?: Date | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  feedback?: string | null;
}
