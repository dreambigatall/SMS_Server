import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { ClassLevel } from '../entities/class-level.entity';
import { AcademicStream } from '../entities/academic-stream.entity';
import { CreateAcademicStreamDto } from './dto/create-academic-stream.dto';
import { UpdateAcademicStreamDto } from './dto/update-academic-stream.dto';
import { assertNoDependencies } from '../../../common/database/dependency-checks';

@Injectable()
export class AcademicStreamsService {
  constructor(
    @InjectRepository(AcademicStream)
    private readonly streamsRepo: Repository<AcademicStream>,
    @InjectRepository(ClassLevel)
    private readonly classLevelsRepo: Repository<ClassLevel>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  private normalizeCode(code?: string | null) {
    const value = code?.trim();
    return value ? value.toUpperCase() : null;
  }

  private async resolveClassLevelOrThrow(
    schoolId: string,
    classLevelId: string,
  ) {
    const classLevel = await this.classLevelsRepo.findOne({
      where: { id: classLevelId, schoolId },
    });
    if (!classLevel) {
      throw new BadRequestException('Class level not found in this school');
    }
    return classLevel;
  }

  async create(schoolId: string, dto: CreateAcademicStreamDto) {
    const classLevel = await this.resolveClassLevelOrThrow(
      schoolId,
      dto.classLevelId,
    );
    const row = this.streamsRepo.create({
      schoolId,
      classLevelId: classLevel.id,
      name: dto.name,
      code: this.normalizeCode(dto.code),
      description: dto.description ?? null,
      status: RecordStatus.ACTIVE,
    });

    try {
      return await this.streamsRepo.save(row);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Stream name or code already exists in this class level',
        );
      }
      throw err;
    }
  }

  async findAll(schoolId: string, classLevelId?: string) {
    if (classLevelId) {
      await this.resolveClassLevelOrThrow(schoolId, classLevelId);
    }
    return this.streamsRepo.find({
      where: classLevelId ? { schoolId, classLevelId } : { schoolId },
      relations: { classLevel: true, sections: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(schoolId: string, id: string) {
    const row = await this.streamsRepo.findOne({
      where: { id, schoolId },
      relations: { classLevel: true, sections: true },
    });
    if (!row) throw new NotFoundException('Academic stream not found');
    return row;
  }

  async update(schoolId: string, id: string, dto: UpdateAcademicStreamDto) {
    const row = await this.streamsRepo.findOne({ where: { id, schoolId } });
    if (!row) throw new NotFoundException('Academic stream not found');

    if (dto.classLevelId && dto.classLevelId !== row.classLevelId) {
      const classLevel = await this.resolveClassLevelOrThrow(
        schoolId,
        dto.classLevelId,
      );
      row.classLevelId = classLevel.id;
    }

    row.name = dto.name ?? row.name;
    row.code = dto.code !== undefined ? this.normalizeCode(dto.code) : row.code;
    row.description =
      dto.description !== undefined
        ? (dto.description ?? null)
        : row.description;

    try {
      return await this.streamsRepo.save(row);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Stream name or code already exists in this class level',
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
          name: 'sections',
          table: 'sections',
          where: `"streamId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
      ],
      'Academic stream cannot be deleted because sections still use it',
    );
    const result = await this.streamsRepo.softDelete({ id, schoolId });
    if (!result.affected) {
      throw new NotFoundException('Academic stream not found');
    }
    return { deleted: true };
  }
}
