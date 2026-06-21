import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';

@Entity({ name: 'subjects' })
@Index('IDX_subjects_school_code_active', ['schoolId', 'code'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class Subject extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'varchar', length: 50 })
  code!: string;
}
