import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Subject } from '../entities/subject.entity';
import { CreateSubjectDto } from './dto/create-subject.dto';
import { UpdateSubjectDto } from './dto/update-subject.dto';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { assertNoDependencies } from '../../../common/database/dependency-checks';
import { PaginationQueryDto } from '../../../common/dtos/pagination.dto';
import { PaginationService } from '../../../common/services/pagination.service';

@Injectable()
export class SubjectsService {
  constructor(
    @InjectRepository(Subject)
    private readonly subjectsRepo: Repository<Subject>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly paginationService: PaginationService,
  ) {}

  async create(schoolId: string, dto: CreateSubjectDto) {
    const row = this.subjectsRepo.create({
      schoolId,
      name: dto.name,
      code: dto.code.trim().toUpperCase(),
      status: RecordStatus.ACTIVE,
    });
    try {
      return await this.subjectsRepo.save(row);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Subject code already exists in this school',
        );
      }
      throw err;
    }
  }

  async findAll(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.subjectsRepo
      .createQueryBuilder('subject')
      .where('subject.schoolId = :schoolId', { schoolId })
      .andWhere('subject.deletedAt IS NULL');

    if (pagination.search) {
      qb.andWhere(
        '(subject.name ILIKE :search OR subject.code ILIKE :search)',
        { search: `%${pagination.search}%` },
      );
    }

    if (pagination.status) {
      qb.andWhere('subject.status = :status', { status: pagination.status });
    }

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'subject.name',
    });
  }

  async findOne(schoolId: string, id: string) {
    const row = await this.subjectsRepo.findOne({ where: { id, schoolId } });
    if (!row) throw new NotFoundException('Subject not found');
    return row;
  }

  async update(schoolId: string, id: string, dto: UpdateSubjectDto) {
    const row = await this.subjectsRepo.findOne({ where: { id, schoolId } });
    if (!row) throw new NotFoundException('Subject not found');
    row.name = dto.name ?? row.name;
    row.code =
      dto.code !== undefined ? dto.code.trim().toUpperCase() : row.code;
    try {
      return await this.subjectsRepo.save(row);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Subject code already exists in this school',
        );
      }
      throw err;
    }
  }

  async remove(schoolId: string, id: string) {
    await this.findOne(schoolId, id);
    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'teacher_assignments',
          table: 'teacher_assignments',
          where: `"subjectId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'assessments',
          table: 'assessments',
          where: `"subjectId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'exam_scores',
          table: 'exam_scores',
          where: `"subjectId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'result_formulas',
          table: 'result_formulas',
          where: `"subjectId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
      ],
      'Subject cannot be deleted because dependent academic records exist',
    );
    const result = await this.subjectsRepo.softDelete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Subject not found');
    return { deleted: true };
  }
}
