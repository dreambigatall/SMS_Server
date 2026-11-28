import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { OnlineExam } from './online-exam.entity';
import { Section } from './section.entity';

/** Which sections (classes) an online exam is assigned to. */
@Entity({ name: 'online_exam_sections' })
@Index('IDX_online_exam_sections_exam_section', ['examId', 'sectionId'], {
  unique: true,
})
@Index('IDX_online_exam_sections_section', ['sectionId'])
export class OnlineExamSection extends BaseEntity {
  @Column({ type: 'uuid' })
  examId!: string;

  @ManyToOne(() => OnlineExam, (exam) => exam.sections, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'examId' })
  exam!: OnlineExam;

  @Column({ type: 'uuid' })
  sectionId!: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sectionId' })
  section!: Section;
}
