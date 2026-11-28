import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { AcademicYear } from './academic-year.entity';
import { AcademicTermType } from '../enums/academic-term-type.enum';

@Entity({ name: 'academic_terms' })
@Index('IDX_academic_terms_school_year', ['schoolId', 'academicYearId'])
@Index(
  'IDX_academic_terms_school_year_sort',
  ['schoolId', 'academicYearId', 'sortOrder'],
  {
    unique: true,
    where: '"deletedAt" IS NULL',
  },
)
@Index(
  'IDX_academic_terms_school_year_name',
  ['schoolId', 'academicYearId', 'name'],
  {
    unique: true,
    where: '"deletedAt" IS NULL',
  },
)
@Index(
  'IDX_academic_terms_school_year_code',
  ['schoolId', 'academicYearId', 'code'],
  {
    unique: true,
    where: '"code" IS NOT NULL AND "deletedAt" IS NULL',
  },
)
@Index('IDX_academic_terms_current_per_year', ['academicYearId'], {
  unique: true,
  where: '"isCurrent" = true AND "deletedAt" IS NULL',
})
export class AcademicTerm extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'uuid' })
  academicYearId!: string;

  @ManyToOne(() => AcademicYear, { onDelete: 'CASCADE' })
  academicYear!: AcademicYear;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 30 })
  type!: AcademicTermType;

  @Column({ type: 'varchar', length: 30, nullable: true })
  code?: string | null;

  @Column({ type: 'int' })
  sortOrder!: number;

  @Column({ type: 'date' })
  startDate!: string;

  @Column({ type: 'date' })
  endDate!: string;

  @Column({ type: 'boolean', default: false })
  isCurrent!: boolean;
}
