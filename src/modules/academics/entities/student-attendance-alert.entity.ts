import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { ParentProfile } from '../../users/entities/parent-profile.entity';
import { AttendanceAlertStatus } from '../attendance/enums/attendance-alert-status.enum';
import { StudentAttendanceRecord } from './student-attendance-record.entity';

@Entity({ name: 'student_attendance_alerts' })
@Index(
  'IDX_student_attendance_alerts_record_parent',
  ['attendanceRecordId', 'parentProfileId'],
  {
    unique: true,
  },
)
export class StudentAttendanceAlert extends BaseEntity {
  @Column({ type: 'uuid' })
  attendanceRecordId!: string;

  @ManyToOne(() => StudentAttendanceRecord, (record) => record.alerts, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'attendanceRecordId' })
  attendanceRecord!: StudentAttendanceRecord;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'uuid' })
  parentProfileId!: string;

  @ManyToOne(() => ParentProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'parentProfileId' })
  parentProfile!: ParentProfile;

  @Column({
    type: 'varchar',
    length: 20,
    default: AttendanceAlertStatus.PENDING,
  })
  alertStatus!: AttendanceAlertStatus;

  @Column({ type: 'timestamptz', nullable: true })
  sentAt?: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  viewedAt?: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  failureReason?: string | null;
}
