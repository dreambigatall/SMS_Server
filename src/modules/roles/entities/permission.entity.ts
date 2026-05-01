import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToMany } from 'typeorm';
import { Role } from './role.entity';

@Entity({ name: 'permissions' })
export class Permission extends BaseEntity {
  @Column({ type: 'varchar', length: 100 })
  @Index({ unique: true })
  key!: string; // e.g. "view_students"

  @Column({ type: 'varchar', length: 255, nullable: true })
  description?: string | null;

  @ManyToMany(() => Role, (role) => role.permissions)
  roles?: Role[];
}
