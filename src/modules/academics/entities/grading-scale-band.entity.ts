import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { GradingScale } from './grading-scale.entity';

@Entity({ name: 'grading_scale_bands' })
@Index('IDX_grading_scale_bands_scale_label', ['gradingScaleId', 'label'], {
  unique: true,
})
export class GradingScaleBand extends BaseEntity {
  @Column({ type: 'uuid' })
  gradingScaleId!: string;

  @ManyToOne(() => GradingScale, (scale) => scale.bands, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'gradingScaleId' })
  gradingScale!: GradingScale;

  @Column({ type: 'varchar', length: 10 })
  label!: string;

  @Column({ type: 'varchar', length: 80, nullable: true })
  remark?: string | null;

  @Column({ type: 'numeric', precision: 8, scale: 2 })
  minScore!: string;

  @Column({ type: 'numeric', precision: 8, scale: 2 })
  maxScore!: string;

  @Column({ type: 'int' })
  sortOrder!: number;
}
