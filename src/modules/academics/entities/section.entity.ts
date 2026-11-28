import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { ClassLevel } from './class-level.entity';
import { AcademicStream } from './academic-stream.entity';

@Entity({ name: 'sections' })
@Index(['schoolId', 'classLevelId'])
@Index(['schoolId', 'streamId'])
export class Section extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'uuid' })
  classLevelId!: string;

  @ManyToOne(() => ClassLevel, (classLevel) => classLevel.sections, {
    onDelete: 'CASCADE',
  })
  classLevel!: ClassLevel;

  @Column({ type: 'uuid', nullable: true })
  streamId?: string | null;

  @ManyToOne(() => AcademicStream, (stream) => stream.sections, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  stream?: AcademicStream | null;

  @Column({ type: 'varchar', length: 50 })
  name!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  roomNumber?: string | null;
}
