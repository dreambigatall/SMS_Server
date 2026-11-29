import {
  Column,
  Entity,
  Index,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { OnlineExam } from './online-exam.entity';

/**
 * The .seb file teachers create with the SEB Config Tool. Kept apart from
 * online_exams so the blob isn't loaded with every exam query.
 */
@Entity({ name: 'online_exam_seb_configs' })
@Index('UQ_online_exam_seb_configs_exam', ['examId'], { unique: true })
export class OnlineExamSebConfig {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid' })
  examId!: string;

  @OneToOne(() => OnlineExam, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'examId' })
  exam!: OnlineExam;

  @Column({ type: 'varchar', length: 200 })
  fileName!: string;

  @Column({ type: 'bytea', select: false })
  content!: Buffer;

  @Column({ type: 'int' })
  sizeBytes!: number;

  @Column({ type: 'varchar', length: 64 })
  sha256!: string;

  @Column({ type: 'uuid', nullable: true })
  uploadedById?: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt!: Date;
}
