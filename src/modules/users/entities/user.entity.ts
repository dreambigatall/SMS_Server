import { BaseEntity } from '../../../common/entities/base.entity';
import {
  Column,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToOne,
} from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { Role } from '../../roles/entities/role.entity';
import { StaffProfile } from './staff-profile.entity';
import { ParentProfile } from './parent-profile.entity';

@Entity({ name: 'users' })
@Index(['email'], { unique: true })
export class User extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, (school) => school.users, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'uuid' })
  roleId!: string;

  @ManyToOne(() => Role, (role) => role.users, { onDelete: 'RESTRICT' })
  role!: Role;

  @ManyToMany(() => Role, (role) => role.assignedUsers, { cascade: false })
  @JoinTable({
    name: 'user_roles',
    joinColumn: { name: 'userId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'roleId', referencedColumnName: 'id' },
  })
  roles?: Role[];

  @Column({ type: 'varchar', length: 255 })
  email!: string;

  @Column({ type: 'varchar', length: 255 })
  passwordHash!: string;

  @Column({ type: 'varchar', length: 100 })
  firstName!: string;

  @Column({ type: 'varchar', length: 100 })
  lastName!: string;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phoneNumber?: string | null;

  @Column({ type: 'int', default: 1 })
  tokenVersion!: number;

  @OneToOne(() => StaffProfile, (p) => p.user, { nullable: true })
  staffProfile?: StaffProfile | null;

  @OneToOne(() => ParentProfile, (p) => p.user, { nullable: true })
  parentProfile?: ParentProfile | null;
}
