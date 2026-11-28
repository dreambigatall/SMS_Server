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
import { AssessmentType } from '../gradebook/enums/assessment-type.enum';
import { AcademicTerm } from './academic-term.entity';
import { AcademicYear } from './academic-year.entity';
import { AssessmentScore } from './assessment-score.entity';
import { Section } from './section.entity';
import { Subject } from './subject.entity';

@Entity({ name: 'assessments' })
@Index('IDX_assessments_school_year_term', [
  'schoolId',
  'academicYearId',
  'academicTermId',
])
@Index('IDX_assessments_section_subject', ['sectionId', 'subjectId'])
export class Assessment extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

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

  @Column({ type: 'varchar', length: 120 })
  title!: string;

  @Column({ type: 'varchar', length: 20 })
  assessmentType!: AssessmentType;

  @Column({ type: 'date' })
  assessmentDate!: string;

  @Column({ type: 'numeric', precision: 8, scale: 2 })
  maxScore!: string;

  @Column({ type: 'uuid' })
  createdByTeacherId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdByTeacherId' })
  createdByTeacher!: User;

  @OneToMany(() => AssessmentScore, (score) => score.assessment)
  scores?: AssessmentScore[];
}
