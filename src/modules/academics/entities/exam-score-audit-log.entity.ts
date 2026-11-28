import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import { ExamScoreAuditAction } from '../exams/enums/exam-score-audit-action.enum';
import { ExamPeriod } from './exam-period.entity';
import { ExamScore } from './exam-score.entity';

@Entity({ name: 'exam_score_audit_logs' })
@Index('IDX_exam_score_audit_period', ['examPeriodId'])
@Index('IDX_exam_score_audit_student', ['studentId'])
export class ExamScoreAuditLog extends BaseEntity {
  @Column({ type: 'uuid' })
  examPeriodId!: string;

  @ManyToOne(() => ExamPeriod, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examPeriodId' })
  examPeriod!: ExamPeriod;

  @Column({ type: 'uuid' })
  examScoreId!: string;

  @ManyToOne(() => ExamScore, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examScoreId' })
  examScore!: ExamScore;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'varchar', length: 20 })
  action!: ExamScoreAuditAction;

  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  previousScore?: string | null;

  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  newScore?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  previousNote?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  newNote?: string | null;

  @Column({ type: 'uuid' })
  changedById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'changedById' })
  changedBy!: User;

  @Column({ type: 'timestamptz' })
  changedAt!: Date;
}
