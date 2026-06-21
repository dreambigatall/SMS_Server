import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, ManyToOne, OneToMany } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { Section } from './section.entity';

@Entity({ name: 'class_levels' })
export class ClassLevel extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'varchar', length: 50 })
  name!: string;

  @OneToMany(() => Section, (section) => section.classLevel)
  sections?: Section[];
}
