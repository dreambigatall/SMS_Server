import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { ResultComponentType } from '../result-rules/enums/result-component-type.enum';
import { ExamPeriod } from './exam-period.entity';
import { ResultFormula } from './result-formula.entity';

@Entity({ name: 'result_formula_components' })
@Index('IDX_result_formula_components_formula_type', [
  'resultFormulaId',
  'componentType',
  'examPeriodId',
])
export class ResultFormulaComponent extends BaseEntity {
  @Column({ type: 'uuid' })
  resultFormulaId!: string;

  @ManyToOne(() => ResultFormula, (formula) => formula.components, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'resultFormulaId' })
  formula!: ResultFormula;

  @Column({ type: 'varchar', length: 40 })
  componentType!: ResultComponentType;

  @Column({ type: 'uuid', nullable: true })
  examPeriodId?: string | null;

  @ManyToOne(() => ExamPeriod, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'examPeriodId' })
  examPeriod?: ExamPeriod | null;

  @Column({ type: 'numeric', precision: 5, scale: 2 })
  weightPercent!: string;

  @Column({ type: 'int' })
  sortOrder!: number;
}
