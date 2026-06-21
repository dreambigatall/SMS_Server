import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import { ReportCardStatus } from '../report-cards/enums/report-card-status.enum';
import { AcademicTerm } from './academic-term.entity';
import { AcademicYear } from './academic-year.entity';
import { Section } from './section.entity';

@Entity({ name: 'published_report_cards' })
@Index(
  'IDX_published_report_cards_unique_scope',
  ['studentId', 'academicYearId', 'academicTermId'],
  { unique: true },
)
@Index('IDX_published_report_cards_school_year', [
  'schoolId',
  'academicYearId',
  'academicTermId',
])
export class PublishedReportCard extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'uuid' })
  sectionId!: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sectionId' })
  section!: Section;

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

  @Column({ type: 'varchar', length: 20 })
  reportStatus!: ReportCardStatus;

  @Column({ type: 'jsonb' })
  snapshot!: Record<string, unknown>;

  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  averageScore?: string | null;

  @Column({ type: 'boolean', default: false })
  isComplete!: boolean;

  @Column({ type: 'timestamptz' })
  publishedAt!: Date;

  @Column({ type: 'uuid' })
  publishedById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'publishedById' })
  publishedBy!: User;

  @Column({ type: 'timestamptz', nullable: true })
  lockedAt?: Date | null;

  @Column({ type: 'uuid', nullable: true })
  lockedById?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lockedById' })
  lockedBy?: User | null;
}
