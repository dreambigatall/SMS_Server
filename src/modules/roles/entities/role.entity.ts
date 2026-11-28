import { BaseEntity } from '../../../common/entities/base.entity';
import {
  Column,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { User } from '../../users/entities/user.entity';
import { Permission } from './permission.entity';

@Entity({ name: 'roles' })
@Index('IDX_roles_school_name_active', ['schoolId', 'name'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
export class Role extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, (school) => school.roles, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string | null;

  @Column({ type: 'boolean', default: false })
  isSystemRole!: boolean;

  @OneToMany(() => User, (user) => user.role)
  users?: User[];

  @ManyToMany(() => User, (user) => user.roles)
  assignedUsers?: User[];

  @ManyToMany(() => Permission, (permission) => permission.roles, {
    cascade: false,
  })
  @JoinTable({
    name: 'role_permissions',
    joinColumn: { name: 'roleId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'permissionId', referencedColumnName: 'id' },
  })
  permissions?: Permission[];
}
