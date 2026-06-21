import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Section } from './section.entity';
import { ExamPeriod } from './exam-period.entity';

@Entity({ name: 'exam_period_sections' })
@Index(
  'IDX_exam_period_sections_period_section',
  ['examPeriodId', 'sectionId'],
  {
    unique: true,
  },
)
@Index('IDX_exam_period_sections_section', ['sectionId'])
export class ExamPeriodSection extends BaseEntity {
  @Column({ type: 'uuid' })
  examPeriodId!: string;

  @ManyToOne(() => ExamPeriod, (period) => period.sections, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'examPeriodId' })
  examPeriod!: ExamPeriod;

  @Column({ type: 'uuid' })
  sectionId!: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sectionId' })
  section!: Section;
}
