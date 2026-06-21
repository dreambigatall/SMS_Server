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
import { AcademicTerm } from './academic-term.entity';
import { AcademicYear } from './academic-year.entity';
import { Section } from './section.entity';
import { StudentAttendanceRecord } from './student-attendance-record.entity';

@Entity({ name: 'student_attendance_sessions' })
@Index('IDX_student_attendance_sessions_school_date', [
  'schoolId',
  'attendanceDate',
])
@Index('IDX_student_attendance_sessions_section_year', [
  'sectionId',
  'academicYearId',
])
export class StudentAttendanceSession extends BaseEntity {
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
  academicYearId!: string;

  @ManyToOne(() => AcademicYear, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'academicYearId' })
  academicYear!: AcademicYear;

  @Column({ type: 'uuid', nullable: true })
  academicTermId?: string | null;

  @ManyToOne(() => AcademicTerm, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'academicTermId' })
  academicTerm?: AcademicTerm | null;

  @Column({ type: 'date' })
  attendanceDate!: string;

  @Column({ type: 'uuid' })
  takenById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'takenById' })
  takenBy!: User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'createdById' })
  createdBy?: User | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updatedById' })
  updatedBy?: User | null;

  @Column({ type: 'timestamptz', nullable: true })
  submittedAt?: Date | null;

  @OneToMany(() => StudentAttendanceRecord, (record) => record.session)
  records?: StudentAttendanceRecord[];
}
