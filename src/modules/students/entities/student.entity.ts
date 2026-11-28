import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne, ManyToMany } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { ParentProfile } from '../../users/entities/parent-profile.entity';
import { AcademicYear } from '../../academics/entities/academic-year.entity';
import { ClassLevel } from '../../academics/entities/class-level.entity';
import { AcademicStream } from '../../academics/entities/academic-stream.entity';

@Entity({ name: 'students' })
@Index(['schoolId', 'admissionNumber'], { unique: true })
export class Student extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, (school) => school.students, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'varchar', length: 100 })
  firstName!: string;

  @Column({ type: 'varchar', length: 100 })
  lastName!: string;

  @Column({ type: 'varchar', length: 50 })
  admissionNumber!: string;

  @Column({ type: 'date' })
  dateOfBirth!: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  gender?: string | null;

  @Column({ type: 'date', nullable: true })
  enrollmentDate?: string | null;

  @Column({ type: 'uuid', nullable: true })
  entryAcademicYearId?: string | null;

  @ManyToOne(() => AcademicYear, { nullable: true, onDelete: 'SET NULL' })
  entryAcademicYear?: AcademicYear | null;

  @Column({ type: 'uuid', nullable: true })
  entryClassLevelId?: string | null;

  @ManyToOne(() => ClassLevel, { nullable: true, onDelete: 'SET NULL' })
  entryClassLevel?: ClassLevel | null;

  @Column({ type: 'uuid', nullable: true })
  entryStreamId?: string | null;

  @ManyToOne(() => AcademicStream, { nullable: true, onDelete: 'SET NULL' })
  entryStream?: AcademicStream | null;

  @ManyToMany(() => ParentProfile, (parent) => parent.students)
  parents?: ParentProfile[];
}
