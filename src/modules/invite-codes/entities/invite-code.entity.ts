import { BaseEntity } from '../../../common/entities/base.entity';
import { ProfileType } from '../../../common/enums/profile-type.enum';
import {
  Column,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  ManyToOne,
} from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { Role } from '../../roles/entities/role.entity';
import { Student } from '../../students/entities/student.entity';

@Entity({ name: 'invite_codes' })
@Index(['code'], { unique: true })
export class InviteCode extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, (school) => school.inviteCodes, {
    onDelete: 'CASCADE',
  })
  school!: School;

  @Column({ type: 'uuid' })
  roleId!: string;

  @ManyToOne(() => Role, { onDelete: 'RESTRICT' })
  role!: Role;

  @ManyToMany(() => Role, { cascade: false })
  @JoinTable({
    name: 'invite_code_roles',
    joinColumn: { name: 'inviteCodeId', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'roleId', referencedColumnName: 'id' },
  })
  roles?: Role[];

  @Column({ type: 'varchar', length: 20 })
  code!: string; // e.g. "TCH-999"

  @Column({ type: 'enum', enum: ProfileType })
  profileType!: ProfileType;

  @Column({ type: 'uuid', nullable: true })
  linkedStudentId?: string | null;

  @ManyToOne(() => Student, { nullable: true, onDelete: 'SET NULL' })
  linkedStudent?: Student | null;

  @Column({ type: 'int', default: 1 })
  maxUses!: number;

  @Column({ type: 'int', default: 0 })
  usesCount!: number;

  @Column({ type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;
}
