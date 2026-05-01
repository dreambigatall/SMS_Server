import { BaseEntity } from '../../../common/entities/base.entity';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  OneToOne,
} from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from './user.entity';

@Entity({ name: 'parent_profiles' })
export class ParentProfile extends BaseEntity {
  @Column({ type: 'uuid' })
  @Index({ unique: true })
  userId!: string;

  @OneToOne(() => User, (u) => u.parentProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'varchar', length: 100, nullable: true })
  occupation?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  homeAddress?: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  nationalId?: string | null;

  @ManyToMany(() => Student, (student) => student.parents)
  @JoinTable({
    name: 'parent_students',
    joinColumn: { name: 'parentProfileId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'studentId', referencedColumnName: 'id' },
  })
  students?: Student[];
}
