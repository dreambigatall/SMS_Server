import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne, ManyToMany } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { ParentProfile } from '../../users/entities/parent-profile.entity';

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

  @ManyToMany(() => ParentProfile, (parent) => parent.students)
  parents?: ParentProfile[];
}
