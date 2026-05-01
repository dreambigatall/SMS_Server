import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, OneToOne } from 'typeorm';
import { User } from './user.entity';

@Entity({ name: 'staff_profiles' })
export class StaffProfile extends BaseEntity {
  @Column({ type: 'uuid' })
  @Index({ unique: true })
  userId!: string;

  @OneToOne(() => User, (u) => u.staffProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'varchar', length: 50, nullable: true })
  employeeId?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  department?: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  designation?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  qualifications?: string | null;

  @Column({ type: 'date', nullable: true })
  joiningDate?: Date | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  salaryGrade?: string | null;
}
