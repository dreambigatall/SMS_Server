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
import {
  OnlineExamStatus,
  ResultsVisibility,
} from '../online-exams/enums/online-exam.enums';
import { AcademicTerm } from './academic-term.entity';
import { AcademicYear } from './academic-year.entity';
import { OnlineExamQuestion } from './online-exam-question.entity';
import { OnlineExamSection } from './online-exam-section.entity';
import { Subject } from './subject.entity';

/** A timed online test that students take in the browser. */
@Entity({ name: 'online_exams' })
@Index('IDX_online_exams_school_year', ['schoolId', 'academicYearId'])
@Index('IDX_online_exams_subject', ['subjectId'])
export class OnlineExam extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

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

  @ManyToOne(() => AcademicTerm, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'academicTermId' })
  academicTerm?: AcademicTerm | null;

  @Column({ type: 'varchar', length: 160 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  instructions?: string | null;

  @Column({ type: 'timestamptz' })
  opensAt!: Date;

  @Column({ type: 'timestamptz' })
  closesAt!: Date;

  @Column({ type: 'int' })
  durationMinutes!: number;

  @Column({ type: 'int', default: 1 })
  maxAttempts!: number;

  @Column({ type: 'boolean', default: false })
  shuffleQuestions!: boolean;

  @Column({ type: 'boolean', default: false })
  shuffleOptions!: boolean;

  @Column({
    type: 'varchar',
    length: 20,
    default: ResultsVisibility.AFTER_CLOSE,
  })
  resultsVisibility!: ResultsVisibility;

  @Column({ type: 'varchar', length: 20, default: OnlineExamStatus.DRAFT })
  examStatus!: OnlineExamStatus;

  @Column({ type: 'numeric', precision: 8, scale: 2, default: 0 })
  totalPoints!: string;

  @Column({ type: 'timestamptz', nullable: true })
  publishedAt?: Date | null;

  /** When true, attempts only work inside Safe Exam Browser. */
  @Column({ type: 'boolean', default: false })
  sebRequired!: boolean;

  /** SEB Config Keys (64 hex chars) accepted for this exam. */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  sebConfigKeys!: string[];

  /** Optional Browser Exam Keys; these change with every SEB version. */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  sebBrowserExamKeys!: string[];

  @Column({ type: 'uuid' })
  createdByUserId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'createdByUserId' })
  createdByUser!: User;

  @OneToMany(() => OnlineExamSection, (row) => row.exam)
  sections?: OnlineExamSection[];

  @OneToMany(() => OnlineExamQuestion, (row) => row.exam)
  questions?: OnlineExamQuestion[];
}
