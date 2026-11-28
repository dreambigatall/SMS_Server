import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { User } from '../../users/entities/user.entity';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { HomeroomAssignment } from '../entities/homeroom-assignment.entity';
import { Section } from '../entities/section.entity';
import { AssignHomeroomDto } from './dto/assign-homeroom.dto';
import { UpdateHomeroomAssignmentDto } from './dto/update-homeroom-assignment.dto';
import { PaginationQueryDto } from '../../../common/dtos/pagination.dto';
import { PaginationService } from '../../../common/services/pagination.service';

@Injectable()
export class HomeroomAssignmentsService {
  constructor(
    @InjectRepository(HomeroomAssignment)
    private readonly homeroomAssignmentsRepo: Repository<HomeroomAssignment>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(Section)
    private readonly sectionsRepo: Repository<Section>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(AcademicTerm)
    private readonly academicTermsRepo: Repository<AcademicTerm>,
    private readonly paginationService: PaginationService,
  ) {}

  private async assertScopedIds(schoolId: string, dto: AssignHomeroomDto) {
    const teacher = await this.usersRepo.findOne({
      where: { id: dto.teacherId, schoolId },
      relations: { staffProfile: true },
    });
    if (!teacher) {
      throw new BadRequestException('Teacher not found in this school');
    }
    if (!teacher.staffProfile) {
      throw new BadRequestException('User must have a staff profile');
    }

    const section = await this.sectionsRepo.findOne({
      where: { id: dto.sectionId, schoolId },
    });
    if (!section) {
      throw new BadRequestException('Section not found in this school');
    }

    const year = await this.academicYearsRepo.findOne({
      where: { id: dto.academicYearId, schoolId },
    });
    if (!year) {
      throw new BadRequestException('Academic year not found in this school');
    }

    if (dto.academicTermId) {
      const term = await this.academicTermsRepo.findOne({
        where: {
          id: dto.academicTermId,
          schoolId,
          academicYearId: dto.academicYearId,
        },
      });
      if (!term) {
        throw new BadRequestException(
          'Academic term not found in this academic year',
        );
      }
    }
  }

  async assign(schoolId: string, dto: AssignHomeroomDto) {
    await this.assertScopedIds(schoolId, dto);

    const existing = await this.homeroomAssignmentsRepo.findOne({
      where: {
        schoolId,
        sectionId: dto.sectionId,
        academicYearId: dto.academicYearId,
        academicTermId: dto.academicTermId ?? IsNull(),
      },
    });

    const row =
      existing ??
      this.homeroomAssignmentsRepo.create({
        schoolId,
        sectionId: dto.sectionId,
        academicYearId: dto.academicYearId,
        academicTermId: dto.academicTermId ?? null,
        status: RecordStatus.ACTIVE,
      });

    row.teacherId = dto.teacherId;
    row.status = RecordStatus.ACTIVE;

    return this.homeroomAssignmentsRepo.save(row);
  }

  async findAllForSchool(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.homeroomAssignmentsRepo
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.teacher', 'teacher')
      .leftJoinAndSelect('assignment.section', 'section')
      .leftJoinAndSelect('section.classLevel', 'classLevel')
      .leftJoinAndSelect('assignment.academicYear', 'academicYear')
      .leftJoinAndSelect('assignment.academicTerm', 'academicTerm')
      .where('assignment.schoolId = :schoolId', { schoolId })
      .andWhere('assignment.deletedAt IS NULL');

    if (pagination.search) {
      qb.andWhere(
        '(teacher.firstName ILIKE :search OR teacher.lastName ILIKE :search OR teacher.email ILIKE :search OR section.name ILIKE :search OR classLevel.name ILIKE :search)',
        { search: `%${pagination.search}%` },
      );
    }

    if (pagination.status) {
      qb.andWhere('assignment.status = :status', {
        status: pagination.status,
      });
    }

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'assignment.createdAt',
    });
  }

  async findMine(schoolId: string, teacherId: string) {
    return this.homeroomAssignmentsRepo.find({
      where: { schoolId, teacherId },
      relations: {
        section: { classLevel: true },
        academicYear: true,
        academicTerm: true,
      },
      order: { createdAt: 'DESC' },
    });
  }

  async update(
    schoolId: string,
    id: string,
    dto: UpdateHomeroomAssignmentDto,
  ) {
    const row = await this.homeroomAssignmentsRepo.findOne({
      where: { id, schoolId },
    });
    if (!row) {
      throw new NotFoundException('Homeroom assignment not found');
    }

    const merged: AssignHomeroomDto = {
      teacherId: dto.teacherId ?? row.teacherId,
      sectionId: dto.sectionId ?? row.sectionId,
      academicYearId: dto.academicYearId ?? row.academicYearId,
      academicTermId:
        dto.academicTermId !== undefined
          ? (dto.academicTermId ?? undefined)
          : (row.academicTermId ?? undefined),
    };

    await this.assertScopedIds(schoolId, merged);

    const scopeChanged =
      merged.sectionId !== row.sectionId ||
      merged.academicYearId !== row.academicYearId ||
      (merged.academicTermId ?? null) !== (row.academicTermId ?? null);

    if (scopeChanged) {
      const conflict = await this.homeroomAssignmentsRepo.findOne({
        where: {
          schoolId,
          sectionId: merged.sectionId,
          academicYearId: merged.academicYearId,
          academicTermId: merged.academicTermId ?? IsNull(),
        },
      });
      if (conflict && conflict.id !== id) {
        throw new ConflictException(
          'Another homeroom assignment already exists for this section and academic scope',
        );
      }
    }

    row.teacherId = merged.teacherId;
    row.sectionId = merged.sectionId;
    row.academicYearId = merged.academicYearId;
    row.academicTermId = merged.academicTermId ?? null;
    row.status = RecordStatus.ACTIVE;

    try {
      return await this.homeroomAssignmentsRepo.save(row);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Another homeroom assignment already exists for this section and academic scope',
        );
      }
      throw err;
    }
  }

  async remove(schoolId: string, id: string) {
    const result = await this.homeroomAssignmentsRepo.softDelete({
      id,
      schoolId,
    });
    if (!result.affected) {
      throw new NotFoundException('Homeroom assignment not found');
    }
    return { deleted: true };
  }
}
