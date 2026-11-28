import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { Student } from '../../students/entities/student.entity';
import { Section } from './section.entity';
import { AcademicYear } from './academic-year.entity';

@Entity({ name: 'section_enrollments' })
@Index(
  'IDX_section_enrollments_student_year_active',
  ['studentId', 'academicYearId'],
  {
    unique: true,
    where: '"deletedAt" IS NULL',
  },
)
export class SectionEnrollment extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  student!: Student;

  @Column({ type: 'uuid' })
  sectionId!: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  section!: Section;

  @Column({ type: 'uuid' })
  academicYearId!: string;

  @ManyToOne(() => AcademicYear, { onDelete: 'CASCADE' })
  academicYear!: AcademicYear;
}
