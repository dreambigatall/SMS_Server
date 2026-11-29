import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Student } from '../../students/entities/student.entity';
import { OnlineExam } from './online-exam.entity';

/** Extra time for one student on one exam (e.g. a learning accommodation). */
@Entity({ name: 'online_exam_accommodations' })
@Index('UQ_online_exam_accommodations_exam_student', ['examId', 'studentId'], {
  unique: true,
})
export class OnlineExamAccommodation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  examId!: string;

  @ManyToOne(() => OnlineExam, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examId' })
  exam!: OnlineExam;

  @Column({ type: 'uuid' })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'studentId' })
  student!: Student;

  @Column({ type: 'int' })
  extraMinutes!: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note?: string | null;

  @Column({ type: 'uuid', nullable: true })
  updatedById?: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
