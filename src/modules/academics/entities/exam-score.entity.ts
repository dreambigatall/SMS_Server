import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import { AcademicTerm } from './academic-term.entity';
import { AcademicYear } from './academic-year.entity';
import { ExamPeriod } from './exam-period.entity';
import { Section } from './section.entity';
import { Subject } from './subject.entity';

@Entity({ name: 'exam_scores' })
@Index(
  'IDX_exam_scores_period_section_subject_student',
  ['examPeriodId', 'sectionId', 'subjectId', 'studentId'],
  { unique: true },
)
@Index('IDX_exam_scores_student', ['studentId'])
export class ExamScore extends BaseEntity {
  @Column({ type: 'uuid' })
  examPeriodId!: string;

  @ManyToOne(() => ExamPeriod, (period) => period.scores, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'examPeriodId' })
  examPeriod!: ExamPeriod;

  @Column({ type: 'uuid' })
  sectionId!: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sectionId' })
  section!: Section;

  @Column({ type: 'uuid' })
  subjectId!: string;

  @ManyToOne(() => Subject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subjectId' })
  subject!: Subject;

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
