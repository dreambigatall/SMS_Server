import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import {
  AttemptPolicy,
  ScoreTargetType,
} from '../online-exams/enums/online-exam.enums';
import { OnlineExam } from './online-exam.entity';

/**
 * Records where an online exam's scores were copied for one section, so a
 * re-push updates the same gradebook assessment / exam period scores.
 */
@Entity({ name: 'online_exam_score_links' })
@Index('IDX_online_exam_score_links_exam', ['examId'])
export class OnlineExamScoreLink {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  examId!: string;

  @ManyToOne(() => OnlineExam, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examId' })
  exam!: OnlineExam;

  @Column({ type: 'uuid' })
  sectionId!: string;

  @Column({ type: 'varchar', length: 20 })
  targetType!: ScoreTargetType;

  @Column({ type: 'uuid', nullable: true })
  assessmentId?: string | null;

  @Column({ type: 'uuid', nullable: true })
  examPeriodId?: string | null;

  @Column({ type: 'varchar', length: 10 })
  attemptPolicy!: AttemptPolicy;

  @Column({ type: 'int', default: 0 })
  pushedCount!: number;

  @Column({ type: 'int', default: 0 })
  skippedCount!: number;

  @Column({ type: 'uuid' })
  pushedById!: string;

  @Column({ type: 'timestamptz' })
  pushedAt!: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
