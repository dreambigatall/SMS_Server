import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, OneToMany } from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Role } from '../../roles/entities/role.entity';
import { InviteCode } from '../../invite-codes/entities/invite-code.entity';
import { Student } from '../../students/entities/student.entity';

@Entity({ name: 'schools' })
export class School extends BaseEntity {
  @Column({ type: 'uuid', nullable: true })
  ownerUserId?: string | null;

  @Column({ type: 'varchar', length: 255 })
  schoolName!: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  schoolCode!: string;

  @Column({ type: 'varchar', length: 255 })
  contactEmail!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address?: string | null;

  @OneToMany(() => Role, (role) => role.school)
  roles?: Role[];

  @OneToMany(() => User, (user) => user.school)
  users?: User[];

  @OneToMany(() => InviteCode, (code) => code.school)
  inviteCodes?: InviteCode[];

  @OneToMany(() => Student, (student) => student.school)
  students?: Student[];
}
