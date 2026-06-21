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
import { AcademicTerm } from './academic-term.entity';
import { AcademicYear } from './academic-year.entity';
import { ClassLevel } from './class-level.entity';
import { GradingScale } from './grading-scale.entity';
import { ResultFormulaComponent } from './result-formula-component.entity';
import { Subject } from './subject.entity';

@Entity({ name: 'result_formulas' })
@Index('IDX_result_formulas_scope', [
  'schoolId',
  'academicYearId',
  'academicTermId',
  'classLevelId',
  'subjectId',
])
export class ResultFormula extends BaseEntity {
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

  @Column({ type: 'uuid', nullable: true })
  classLevelId?: string | null;

  @ManyToOne(() => ClassLevel, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'classLevelId' })
  classLevel?: ClassLevel | null;

  @Column({ type: 'uuid', nullable: true })
  subjectId?: string | null;

  @ManyToOne(() => Subject, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subjectId' })
  subject?: Subject | null;

  @Column({ type: 'uuid' })
  gradingScaleId!: string;

  @ManyToOne(() => GradingScale, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'gradingScaleId' })
  gradingScale!: GradingScale;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'boolean', default: false })
  isDefault!: boolean;

  @OneToMany(() => ResultFormulaComponent, (component) => component.formula)
  components?: ResultFormulaComponent[];
}
