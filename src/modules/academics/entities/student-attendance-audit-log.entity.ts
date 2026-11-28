import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';
import { Student } from '../../students/entities/student.entity';
import { User } from '../../users/entities/user.entity';
import { AttendanceAuditAction } from '../attendance/enums/attendance-audit-action.enum';
import { StudentAttendanceStatus } from '../attendance/enums/student-attendance-status.enum';
import { StudentAttendanceRecord } from './student-attendance-record.entity';
import { StudentAttendanceSession } from './student-attendance-session.entity';

@Entity({ name: 'student_attendance_audit_logs' })
@Index('IDX_student_attendance_audit_school_changed', ['schoolId', 'changedAt'])
@Index('IDX_student_attendance_audit_session', ['sessionId'])
@Index('IDX_student_attendance_audit_student', ['studentId'])
export class StudentAttendanceAuditLog extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'schoolId' })
  school!: School;

  @Column({ type: 'uuid' })
  sessionId!: string;

  @ManyToOne(() => StudentAttendanceSession, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sessionId' })
  session!: StudentAttendanceSession;

  @Column({ type: 'uuid' })
  attendanceRecordId!: string;

  @ManyToOne(() => StudentAttendanceRecord, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attendanceRecordId' })
  attendanceRecord!: StudentAttendanceRecord;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'varchar', length: 20 })
  action!: AttendanceAuditAction;

  @Column({ type: 'varchar', length: 20, nullable: true })
  previousStatus?: StudentAttendanceStatus | null;

  @Column({ type: 'varchar', length: 20 })
  newStatus!: StudentAttendanceStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  previousNote?: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  newNote?: string | null;

  @Column({ type: 'uuid' })
  changedById!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'changedById' })
  changedBy!: User;

  @Column({ type: 'timestamptz' })
  changedAt!: Date;
}
