import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';

@Entity({ name: 'academic_years' })
@Index(['schoolId', 'isCurrent'])
export class AcademicYear extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'varchar', length: 50 })
  name!: string;

  @Column({ type: 'date' })
  startDate!: string;

  @Column({ type: 'date' })
  endDate!: string;

  @Column({ type: 'boolean', default: false })
  isCurrent!: boolean;
}
