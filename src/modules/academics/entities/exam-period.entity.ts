import { BaseEntity } from '../../../common/entities/base.entity';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { User } from '../../users/entities/user.entity';
import { ExamPeriodStatus } from '../exams/enums/exam-period-status.enum';
import { AcademicTerm } from './academic-term.entity';
import { AcademicYear } from './academic-year.entity';
import { ExamPeriodSection } from './exam-period-section.entity';
import { ExamScore } from './exam-score.entity';

@Entity({ name: 'exam_periods' })
@Index('IDX_exam_periods_school_year_term', [
  'schoolId',
  'academicYearId',
  'academicTermId',
])
@Index(['schoolId', 'academicYearId', 'name'], { unique: true })
export class ExamPeriod extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

  @Column({ type: 'uuid' })
  academicYearId!: string;

  @ManyToOne(() => AcademicYear, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'academicYearId' })
  academicYear!: AcademicYear;

  @Column({ type: 'uuid', nullable: true })
  academicTermId?: string | null;

  @ManyToOne(() => AcademicTerm, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'academicTermId' })
  academicTerm?: AcademicTerm | null;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'date' })
  startDate!: string;

  @Column({ type: 'date' })
  endDate!: string;

  @Column({ type: 'numeric', precision: 8, scale: 2 })
  maxScore!: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: ExamPeriodStatus.DRAFT,
  })
  examStatus!: ExamPeriodStatus;

  @Column({ type: 'uuid' })
  createdByUserId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdByUserId' })
  createdByUser!: User;

  @OneToMany(() => ExamPeriodSection, (section) => section.examPeriod)
  sections?: ExamPeriodSection[];

  @OneToMany(() => ExamScore, (score) => score.examPeriod)
  scores?: ExamScore[];
}
