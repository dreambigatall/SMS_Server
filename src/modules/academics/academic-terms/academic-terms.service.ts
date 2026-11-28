import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { AcademicYear } from '../entities/academic-year.entity';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicTermType } from '../enums/academic-term-type.enum';
import { CreateAcademicTermDto } from './dto/create-academic-term.dto';
import { UpdateAcademicTermDto } from './dto/update-academic-term.dto';
import { assertNoDependencies } from '../../../common/database/dependency-checks';

@Injectable()
export class AcademicTermsService {
  constructor(
    @InjectRepository(AcademicTerm)
    private readonly academicTermsRepo: Repository<AcademicTerm>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    private readonly dataSource: DataSource,
  ) {}

  private assertDateRange(startDate: string, endDate: string) {
    if (new Date(endDate) <= new Date(startDate)) {
      throw new BadRequestException('endDate must be after startDate');
    }
  }

  private async resolveYearOrThrow(schoolId: string, academicYearId: string) {
    const year = await this.academicYearsRepo.findOne({
      where: { id: academicYearId, schoolId },
    });
    if (!year) {
      throw new BadRequestException('Academic year not found in this school');
    }
    return year;
  }

  private assertTermInsideYear(
    startDate: string,
    endDate: string,
    year: AcademicYear,
  ) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (start < new Date(year.startDate) || end > new Date(year.endDate)) {
      throw new BadRequestException(
        'Term dates must stay inside the academic year date range',
      );
    }
  }

  private async assertNoOverlap(
    schoolId: string,
    academicYearId: string,
    startDate: string,
    endDate: string,
    excludeId?: string,
  ) {
    const where = excludeId
      ? { schoolId, academicYearId, id: Not(excludeId) }
      : { schoolId, academicYearId };
    const terms = await this.academicTermsRepo.find({ where });

    const start = new Date(startDate);
    const end = new Date(endDate);
    const overlaps = terms.some(
      (term) =>
        start <= new Date(term.endDate) && end >= new Date(term.startDate),
    );
    if (overlaps) {
      throw new ConflictException(
        'Term date range overlaps another term in this academic year',
      );
    }
  }

  private normalizeCode(code?: string | null) {
    const value = code?.trim();
    return value ? value.toUpperCase() : null;
  }

  private async nextSortOrder(schoolId: string, academicYearId: string) {
    const row = await this.academicTermsRepo.findOne({
      where: { schoolId, academicYearId },
      order: { sortOrder: 'DESC' },
    });
    return (row?.sortOrder ?? 0) + 1;
  }

  async create(schoolId: string, dto: CreateAcademicTermDto) {
    const year = await this.resolveYearOrThrow(schoolId, dto.academicYearId);
    this.assertDateRange(dto.startDate, dto.endDate);
    this.assertTermInsideYear(dto.startDate, dto.endDate, year);
    await this.assertNoOverlap(
      schoolId,
      dto.academicYearId,
      dto.startDate,
      dto.endDate,
    );

    const sortOrder =
      dto.sortOrder ?? (await this.nextSortOrder(schoolId, dto.academicYearId));
    const isCurrent = dto.isCurrent ?? false;

    return this.dataSource.transaction(async (manager) => {
      if (isCurrent) {
        await manager.update(
          AcademicTerm,
          { schoolId, academicYearId: dto.academicYearId },
          { isCurrent: false },
        );
      }

      const row = manager.create(AcademicTerm, {
        schoolId,
        academicYearId: dto.academicYearId,
        name: dto.name,
        type: dto.type ?? AcademicTermType.CUSTOM,
        code: this.normalizeCode(dto.code),
        sortOrder,
        startDate: dto.startDate,
        endDate: dto.endDate,
        isCurrent,
        status: RecordStatus.ACTIVE,
      });

      try {
        return await manager.save(row);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException(
            'Academic term name, code, sort order, or current flag conflicts in this year',
          );
        }
        throw err;
      }
    });
  }

  async findAll(schoolId: string, academicYearId?: string) {
    if (academicYearId) {
      await this.resolveYearOrThrow(schoolId, academicYearId);
    }

    return this.academicTermsRepo.find({
      where: academicYearId ? { schoolId, academicYearId } : { schoolId },
      relations: { academicYear: true },
      order: { academicYear: { startDate: 'DESC' }, sortOrder: 'ASC' },
    });
  }

  async findOne(schoolId: string, id: string) {
    const row = await this.academicTermsRepo.findOne({
      where: { id, schoolId },
      relations: { academicYear: true },
    });
    if (!row) throw new NotFoundException('Academic term not found');
    return row;
  }

  async update(schoolId: string, id: string, dto: UpdateAcademicTermDto) {
    const row = await this.academicTermsRepo.findOne({
      where: { id, schoolId },
    });
    if (!row) throw new NotFoundException('Academic term not found');

    const academicYearId = dto.academicYearId ?? row.academicYearId;
    const year = await this.resolveYearOrThrow(schoolId, academicYearId);
    const startDate = dto.startDate ?? row.startDate;
    const endDate = dto.endDate ?? row.endDate;

    this.assertDateRange(startDate, endDate);
    this.assertTermInsideYear(startDate, endDate, year);
    await this.assertNoOverlap(
      schoolId,
      academicYearId,
      startDate,
      endDate,
      id,
    );

    const nextCurrent = dto.isCurrent ?? row.isCurrent;

    return this.dataSource.transaction(async (manager) => {
      if (nextCurrent) {
        await manager
          .createQueryBuilder()
          .update(AcademicTerm)
          .set({ isCurrent: false })
          .where('"schoolId" = :schoolId', { schoolId })
          .andWhere('"academicYearId" = :academicYearId', { academicYearId })
          .andWhere('"id" != :id', { id })
          .execute();
      }

      row.academicYearId = academicYearId;
      row.name = dto.name ?? row.name;
      row.type = dto.type ?? row.type;
      row.code =
        dto.code !== undefined ? this.normalizeCode(dto.code) : row.code;
      row.sortOrder = dto.sortOrder ?? row.sortOrder;
      row.startDate = startDate;
      row.endDate = endDate;
      row.isCurrent = nextCurrent;

      try {
        return await manager.save(row);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException(
            'Academic term name, code, sort order, or current flag conflicts in this year',
          );
        }
        throw err;
      }
    });
  }

  async remove(schoolId: string, id: string) {
    await this.findOne(schoolId, id);
    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'teacher_assignments',
          table: 'teacher_assignments',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'homeroom_assignments',
          table: 'homeroom_assignments',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'attendance_sessions',
          table: 'student_attendance_sessions',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'assessments',
          table: 'assessments',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'exam_periods',
          table: 'exam_periods',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'exam_scores',
          table: 'exam_scores',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'result_formulas',
          table: 'result_formulas',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'published_report_cards',
          table: 'published_report_cards',
          where: `"academicTermId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
      ],
      'Academic term cannot be deleted because dependent academic records exist',
    );
    const result = await this.academicTermsRepo.softDelete({ id, schoolId });
    if (!result.affected)
      throw new NotFoundException('Academic term not found');
    return { deleted: true };
  }
}
