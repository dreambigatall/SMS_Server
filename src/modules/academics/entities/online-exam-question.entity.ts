import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { OnlineQuestionType } from '../online-exams/enums/online-exam.enums';
import { OnlineExam } from './online-exam.entity';

export type QuestionOption = { id: string; text: string };

/**
 * The answer key. Never sent to students while an exam is running.
 * - choice / true-false questions: correctOptionIds
 * - short answer: acceptedAnswers (empty = graded manually)
 */
export type QuestionAnswerKey = {
  correctOptionIds?: string[];
  acceptedAnswers?: string[];
};

@Entity({ name: 'online_exam_questions' })
@Index('IDX_online_exam_questions_exam_position', ['examId', 'position'])
export class OnlineExamQuestion extends BaseEntity {
  @Column({ type: 'uuid' })
  examId!: string;

  @ManyToOne(() => OnlineExam, (exam) => exam.questions, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'examId' })
  exam!: OnlineExam;

  @Column({ type: 'int' })
  position!: number;

  @Column({ type: 'varchar', length: 30 })
  type!: OnlineQuestionType;

  @Column({ type: 'text' })
  prompt!: string;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  options!: QuestionOption[];

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  answerKey!: QuestionAnswerKey;

  @Column({ type: 'numeric', precision: 6, scale: 2 })
  points!: string;

  @Column({ type: 'text', nullable: true })
  explanation?: string | null;
}
