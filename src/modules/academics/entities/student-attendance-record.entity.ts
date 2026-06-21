import { BaseEntity } from '../../../common/entities/base.entity';
import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
} from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import { StudentAttendanceStatus } from '../attendance/enums/student-attendance-status.enum';
import { StudentAttendanceAlert } from './student-attendance-alert.entity';
import { StudentAttendanceSession } from './student-attendance-session.entity';

@Entity({ name: 'student_attendance_records' })
@Index(
  'IDX_student_attendance_records_session_student',
  ['sessionId', 'studentId'],
  {
    unique: true,
  },
)
@Index('IDX_student_attendance_records_student', ['studentId'])
export class StudentAttendanceRecord extends BaseEntity {
  @Column({ type: 'uuid' })
  sessionId!: string;

  @ManyToOne(() => StudentAttendanceSession, (session) => session.records, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'sessionId' })
  session!: StudentAttendanceSession;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'varchar', length: 20 })
  attendanceStatus!: StudentAttendanceStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note?: string | null;

  @Column({ type: 'uuid' })
  markedById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'markedById' })
  markedBy!: User;

  @Column({ type: 'timestamptz' })
  markedAt!: Date;

  @OneToMany(() => StudentAttendanceAlert, (alert) => alert.attendanceRecord)
  alerts?: StudentAttendanceAlert[];
}
