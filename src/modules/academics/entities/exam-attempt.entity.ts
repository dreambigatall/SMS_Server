import { BaseEntity } from '../../../common/entities/base.entity';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import {
  AttemptGradingStatus,
  ExamAttemptStatus,
} from '../online-exams/enums/online-exam.enums';
import { ExamAttemptAnswer } from './exam-attempt-answer.entity';
import { OnlineExam } from './online-exam.entity';

/** One student's sitting of an online exam. Times are server-authoritative. */
@Entity({ name: 'exam_attempts' })
@Index(
  'IDX_exam_attempts_exam_student_number',
  ['examId', 'studentId', 'attemptNumber'],
  { unique: true, where: '"deletedAt" IS NULL' },
)
@Index('IDX_exam_attempts_one_in_progress', ['examId', 'studentId'], {
  unique: true,
  where: `"attemptStatus" = 'IN_PROGRESS' AND "deletedAt" IS NULL`,
})
@Index('IDX_exam_attempts_status_deadline', ['attemptStatus', 'deadlineAt'])
export class ExamAttempt extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @Column({ type: 'uuid' })
  examId!: string;

  @ManyToOne(() => OnlineExam, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examId' })
  exam!: OnlineExam;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'int' })
  attemptNumber!: number;

  @Column({
    type: 'varchar',
    length: 20,
    default: ExamAttemptStatus.IN_PROGRESS,
  })
  attemptStatus!: ExamAttemptStatus;

  @Column({ type: 'timestamptz' })
  startedAt!: Date;

  @Column({ type: 'timestamptz' })
  deadlineAt!: Date;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt?: Date | null;

  /** Seeds the per-attempt question/option shuffle. */
  @Column({ type: 'int' })
  shuffleSeed!: number;

  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  score?: string | null;

  @Column({ type: 'numeric', precision: 8, scale: 2 })
  maxScore!: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: AttemptGradingStatus.PENDING,
  })
  gradingStatus!: AttemptGradingStatus;

  @Column({ type: 'boolean', default: false })
  startedInSeb!: boolean;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ipAddress?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent?: string | null;

  @OneToMany(() => ExamAttemptAnswer, (answer) => answer.attempt)
  answers?: ExamAttemptAnswer[];
}
