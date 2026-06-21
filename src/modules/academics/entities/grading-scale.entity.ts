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
import { GradingScaleBand } from './grading-scale-band.entity';

@Entity({ name: 'grading_scales' })
@Index(['schoolId', 'name'], { unique: true })
export class GradingScale extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'boolean', default: false })
  isDefault!: boolean;

  @OneToMany(() => GradingScaleBand, (band) => band.gradingScale)
  bands?: GradingScaleBand[];
}
