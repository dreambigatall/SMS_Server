import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import { Assessment } from './assessment.entity';

@Entity({ name: 'assessment_scores' })
@Index(
  'IDX_assessment_scores_assessment_student',
  ['assessmentId', 'studentId'],
  {
    unique: true,
  },
)
@Index('IDX_assessment_scores_student', ['studentId'])
export class AssessmentScore extends BaseEntity {
  @Column({ type: 'uuid' })
  assessmentId!: string;

  @ManyToOne(() => Assessment, (assessment) => assessment.scores, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'assessmentId' })
  assessment!: Assessment;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  score?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note?: string | null;

  @Column({ type: 'uuid' })
  gradedById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'gradedById' })
  gradedBy!: User;

  @Column({ type: 'timestamptz' })
  gradedAt!: Date;
}
