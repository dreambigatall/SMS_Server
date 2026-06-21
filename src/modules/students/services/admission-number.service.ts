import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AcademicYear } from '../../academics/entities/academic-year.entity';
import {
  AdmissionNumberResetPolicy,
  AdmissionNumberSetting,
  AdmissionNumberYearMode,
} from '../entities/admission-number-setting.entity';
import { Student } from '../entities/student.entity';
import { UpdateAdmissionNumberSettingsDto } from '../dto/update-admission-number-settings.dto';
import { RecordStatus } from '../../../common/enums/record-status.enum';

type FormatContext = {
  yearToken?: string;
  resetKey: string;
};

const DEFAULT_SETTINGS = {
  status: RecordStatus.ACTIVE,
  prefix: 'ADM',
  separator: '-',
  yearMode: AdmissionNumberYearMode.CALENDAR_YEAR,
  sequencePadding: 4,
  resetPolicy: AdmissionNumberResetPolicy.CALENDAR_YEAR,
  nextSequence: 1,
  lastResetKey: null,
};

@Injectable()
export class AdmissionNumberService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(AdmissionNumberSetting)
    private readonly settingsRepo: Repository<AdmissionNumberSetting>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
  ) {}

  async getSettings(schoolId: string) {
    const settings = await this.settingsRepo.findOne({ where: { schoolId } });
    return this.withPreview(settings ?? this.settingsRepo.create({
      schoolId,
      ...DEFAULT_SETTINGS,
    }));
  }

  async upsertSettings(schoolId: string, dto: UpdateAdmissionNumberSettingsDto) {
    let settings = await this.settingsRepo.findOne({ where: { schoolId } });
    if (!settings) {
      settings = this.settingsRepo.create({
        schoolId,
        ...DEFAULT_SETTINGS,
      });
    }

    settings.prefix = dto.prefix.toUpperCase();
    settings.separator = dto.separator;
    settings.yearMode = dto.yearMode;
    settings.sequencePadding = dto.sequencePadding;
    settings.resetPolicy = dto.resetPolicy;
    settings.nextSequence = dto.nextSequence ?? settings.nextSequence ?? 1;

    const context = await this.buildFormatContext(schoolId, settings);
    settings.lastResetKey = settings.lastResetKey ?? context.resetKey;

    return this.withPreview(await this.settingsRepo.save(settings));
  }

  async generate(schoolId: string) {
    return this.dataSource.transaction(async (manager) => {
      const settingsRepo = manager.getRepository(AdmissionNumberSetting);
      const studentsRepo = manager.getRepository(Student);

      let settings = await settingsRepo.findOne({
        where: { schoolId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!settings) {
        settings = settingsRepo.create({
          schoolId,
          ...DEFAULT_SETTINGS,
        });
        settings = await settingsRepo.save(settings);
        settings = await settingsRepo.findOne({
          where: { schoolId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!settings) throw new NotFoundException('Admission settings not found');
      }

      const context = await this.buildFormatContext(schoolId, settings);
      if (this.shouldReset(settings, context.resetKey)) {
        settings.nextSequence = 1;
        settings.lastResetKey = context.resetKey;
      }

      let admissionNumber = this.format(settings, context, settings.nextSequence);
      while (
        await studentsRepo.exist({
          where: { schoolId, admissionNumber },
          withDeleted: true,
        })
      ) {
        settings.nextSequence += 1;
        admissionNumber = this.format(settings, context, settings.nextSequence);
      }

      settings.nextSequence += 1;
      settings.lastResetKey = context.resetKey;
      await settingsRepo.save(settings);

      return {
        admissionNumber,
        nextSequence: settings.nextSequence,
      };
    });
  }

  private async withPreview(settings: AdmissionNumberSetting) {
    const context = await this.buildFormatContext(settings.schoolId, settings);
    return {
      ...settings,
      preview: this.format(settings, context, settings.nextSequence ?? 1),
    };
  }

  private async buildFormatContext(
    schoolId: string,
    settings: Pick<
      AdmissionNumberSetting,
      'yearMode' | 'resetPolicy'
    >,
  ): Promise<FormatContext> {
    const now = new Date();
    const calendarYear = String(now.getFullYear());
    const academicYear =
      settings.yearMode === AdmissionNumberYearMode.ACADEMIC_YEAR ||
      settings.resetPolicy === AdmissionNumberResetPolicy.ACADEMIC_YEAR
        ? await this.academicYearsRepo.findOne({
            where: { schoolId, isCurrent: true },
            order: { startDate: 'DESC' },
          })
        : null;

    const academicYearToken = academicYear
      ? String(new Date(academicYear.startDate).getFullYear())
      : calendarYear;
    const yearToken =
      settings.yearMode === AdmissionNumberYearMode.NONE
        ? undefined
        : settings.yearMode === AdmissionNumberYearMode.ACADEMIC_YEAR
          ? academicYearToken
          : calendarYear;

    const resetKey =
      settings.resetPolicy === AdmissionNumberResetPolicy.NEVER
        ? 'never'
        : settings.resetPolicy === AdmissionNumberResetPolicy.ACADEMIC_YEAR
          ? `academic:${academicYear?.id ?? calendarYear}`
          : `calendar:${calendarYear}`;

    return { yearToken, resetKey };
  }

  private shouldReset(settings: AdmissionNumberSetting, resetKey: string) {
    return (
      settings.resetPolicy !== AdmissionNumberResetPolicy.NEVER &&
      settings.lastResetKey !== null &&
      settings.lastResetKey !== resetKey
    );
  }

  private format(
    settings: Pick<
      AdmissionNumberSetting,
      'prefix' | 'separator' | 'sequencePadding'
    >,
    context: FormatContext,
    sequence: number,
  ) {
    const parts = [
      settings.prefix,
      context.yearToken,
      String(sequence).padStart(settings.sequencePadding, '0'),
    ].filter(Boolean);

    return parts.join(settings.separator);
  }
}
