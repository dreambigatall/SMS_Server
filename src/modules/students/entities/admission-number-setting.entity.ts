import { BaseEntity } from '../../../common/entities/base.entity';
import { Column, Entity, Index, ManyToOne } from 'typeorm';
import { School } from '../../schools/entities/school.entity';

export enum AdmissionNumberYearMode {
  NONE = 'NONE',
  CALENDAR_YEAR = 'CALENDAR_YEAR',
  ACADEMIC_YEAR = 'ACADEMIC_YEAR',
}

export enum AdmissionNumberResetPolicy {
  NEVER = 'NEVER',
  CALENDAR_YEAR = 'CALENDAR_YEAR',
  ACADEMIC_YEAR = 'ACADEMIC_YEAR',
}

@Entity({ name: 'admission_number_settings' })
@Index(['schoolId'], { unique: true })
export class AdmissionNumberSetting extends BaseEntity {
  @Column({ type: 'uuid' })
  schoolId!: string;

  @ManyToOne(() => School, { onDelete: 'CASCADE' })
  school!: School;

  @Column({ type: 'varchar', length: 20, default: 'ADM' })
  prefix!: string;

  @Column({ type: 'varchar', length: 3, default: '-' })
  separator!: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: AdmissionNumberYearMode.CALENDAR_YEAR,
  })
  yearMode!: AdmissionNumberYearMode;

  @Column({ type: 'int', default: 4 })
  sequencePadding!: number;

  @Column({
    type: 'varchar',
    length: 20,
    default: AdmissionNumberResetPolicy.CALENDAR_YEAR,
  })
  resetPolicy!: AdmissionNumberResetPolicy;

  @Column({ type: 'int', default: 1 })
  nextSequence!: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lastResetKey?: string | null;
}
