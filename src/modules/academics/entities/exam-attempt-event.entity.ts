import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ExamAttemptEventType } from '../online-exams/enums/online-exam.enums';
import { ExamAttempt } from './exam-attempt.entity';

/** Append-only audit/proctoring log for an attempt. */
@Entity({ name: 'exam_attempt_events' })
@Index('IDX_exam_attempt_events_attempt', ['attemptId', 'createdAt'])
export class ExamAttemptEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  attemptId!: string;

  @ManyToOne(() => ExamAttempt, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attemptId' })
  attempt!: ExamAttempt;

  @Column({ type: 'varchar', length: 40 })
  type!: ExamAttemptEventType;

  @Column({ type: 'jsonb', nullable: true })
  details?: Record<string, unknown> | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ipAddress?: string | null;

  @Column({ type: 'uuid', nullable: true })
  actorUserId?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;
}
