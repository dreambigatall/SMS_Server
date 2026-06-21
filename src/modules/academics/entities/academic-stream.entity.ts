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
import { ClassLevel } from './class-level.entity';
import { Section } from './section.entity';

@Entity({ name: 'academic_streams' })
@Index('IDX_academic_streams_school_class_level', ['schoolId', 'classLevelId'])
@Index(
  'IDX_academic_streams_school_class_level_name',
  ['schoolId', 'classLevelId', 'name'],
  {
    unique: true,
    where: '"deletedAt" IS NULL',
  },
)
@Index(
  'IDX_academic_streams_school_class_level_code',
  ['schoolId', 'classLevelId', 'code'],
  {
    unique: true,
    where: '"code" IS NOT NULL AND "deletedAt" IS NULL',
  },
)
export class AcademicStream extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

  @Column({ type: 'uuid' })
  classLevelId!: string;

  @ManyToOne(() => ClassLevel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'classLevelId' })
  classLevel!: ClassLevel;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  code?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string | null;

  @OneToMany(() => Section, (section) => section.stream)
  sections?: Section[];
}
