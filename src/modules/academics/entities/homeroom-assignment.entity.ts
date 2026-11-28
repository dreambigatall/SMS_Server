import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { School } from '../../schools/entities/school.entity';
import { Section } from './section.entity';
import { AcademicYear } from './academic-year.entity';
import { AcademicTerm } from './academic-term.entity';

@Entity({ name: 'homeroom_assignments' })
@Index('IDX_homeroom_assignments_school_year', ['schoolId', 'academicYearId'])
@Index('IDX_homeroom_assignments_teacher', ['teacherId'])
@Index('IDX_homeroom_assignments_year_scope', ['sectionId', 'academicYearId'], {
  unique: true,
  where: '"academicTermId" IS NULL AND "deletedAt" IS NULL',
})
@Index(
  'IDX_homeroom_assignments_term_scope',
  ['sectionId', 'academicYearId', 'academicTermId'],
  {
    unique: true,
    where: '"academicTermId" IS NOT NULL AND "deletedAt" IS NULL',
  },
)
export class HomeroomAssignment extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

  @Column({ type: 'uuid' })
  teacherId!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'teacherId' })
  teacher!: User;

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
}
