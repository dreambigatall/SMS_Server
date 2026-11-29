import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { User } from '../../users/entities/user.entity';
import { OnlineQuestionType } from '../online-exams/enums/online-exam.enums';
import { ClassLevel } from './class-level.entity';
import type {
  QuestionAnswerKey,
  QuestionOption,
} from './online-exam-question.entity';
import { Subject } from './subject.entity';

export enum QuestionDifficulty {
  EASY = 'EASY',
  MEDIUM = 'MEDIUM',
  HARD = 'HARD',
}

/** A reusable question, shared per subject across the school. */
@Entity({ name: 'question_bank_items' })
@Index('IDX_question_bank_items_school_subject', ['schoolId', 'subjectId'])
@Index(
  'UQ_question_bank_items_content',
  ['schoolId', 'subjectId', 'contentHash'],
  { unique: true, where: '"deletedAt" IS NULL' },
)
export class QuestionBankItem extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

  @Column({ type: 'uuid' })
  subjectId!: string;

  @ManyToOne(() => Subject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subjectId' })
  subject!: Subject;

  /** Optional grade the question is aimed at. */
  @Column({ type: 'uuid', nullable: true })
  classLevelId?: string | null;

  @ManyToOne(() => ClassLevel, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'classLevelId' })
  classLevel?: ClassLevel | null;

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

  @Column({ type: 'varchar', length: 10, nullable: true })
  difficulty?: QuestionDifficulty | null;

  /** Lower-cased topic tags, e.g. "fractions", "unit 3". */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags!: string[];

  /** sha256 of type + prompt + options + answers, to avoid duplicates. */
  @Column({ type: 'varchar', length: 64 })
  contentHash!: string;

  @Column({ type: 'int', default: 0 })
  usageCount!: number;

  @Column({ type: 'timestamptz', nullable: true })
  lastUsedAt?: Date | null;

  @Column({ type: 'uuid' })
  createdByUserId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdByUserId' })
  createdByUser!: User;
}
