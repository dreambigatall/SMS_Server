import { BaseEntity } from '../../../common/entities/base.entity';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
} from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from './user.entity';

/**
 * Links a login account (User) to a student record. One active account per
 * student; soft-deleted links don't block issuing a new account.
 */
@Entity({ name: 'student_profiles' })
@Index('IDX_student_profiles_user_active', ['userId'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
@Index('IDX_student_profiles_student_active', ['studentId'], {
  unique: true,
  where: '"deletedAt" IS NULL',
})
@Index('IDX_student_profiles_school', ['schoolId'])
export class StudentProfile extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @Column({ type: 'uuid' })
  userId!: string;

  @OneToOne(() => User, (u) => u.studentProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;
}
