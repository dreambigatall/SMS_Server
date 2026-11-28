import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import { AssessmentScoreAuditAction } from '../gradebook/enums/assessment-score-audit-action.enum';
import { Assessment } from './assessment.entity';
import { AssessmentScore } from './assessment-score.entity';

@Entity({ name: 'assessment_score_audit_logs' })
@Index('IDX_assessment_score_audit_assessment', ['assessmentId'])
@Index('IDX_assessment_score_audit_student', ['studentId'])
export class AssessmentScoreAuditLog extends BaseEntity {
  @Column({ type: 'uuid' })
  assessmentId!: string;

  @ManyToOne(() => Assessment, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assessmentId' })
  assessment!: Assessment;

  @Column({ type: 'uuid' })
  assessmentScoreId!: string;

  @ManyToOne(() => AssessmentScore, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'assessmentScoreId' })
  assessmentScore!: AssessmentScore;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'varchar', length: 20 })
  action!: AssessmentScoreAuditAction;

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
