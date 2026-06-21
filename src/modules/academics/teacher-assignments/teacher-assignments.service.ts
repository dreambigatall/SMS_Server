import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { User } from '../../users/entities/user.entity';
import { Subject } from '../entities/subject.entity';
import { Section } from '../entities/section.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { AcademicTerm } from '../entities/academic-term.entity';
import { CreateTeacherAssignmentDto } from './dto/create-teacher-assignment.dto';
import { UpdateTeacherAssignmentDto } from './dto/update-teacher-assignment.dto';
import { TeacherAssignmentRole } from '../enums/teacher-assignment-role.enum';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { TeacherAssignmentsQueryDto } from './dto/teacher-assignments-query.dto';
import { PaginationService } from '../../../common/services/pagination.service';

@Injectable()
export class TeacherAssignmentsService {
  constructor(
    @InjectRepository(TeacherAssignment)
    private readonly assignmentsRepo: Repository<TeacherAssignment>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(Subject)
    private readonly subjectsRepo: Repository<Subject>,
    @InjectRepository(Section)
    private readonly sectionsRepo: Repository<Section>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(AcademicTerm)
    private readonly academicTermsRepo: Repository<AcademicTerm>,
    private readonly paginationService: PaginationService,
  ) {}

  private async assertScopedIds(
    schoolId: string,
    dto: CreateTeacherAssignmentDto,
  ) {
    const teacher = await this.usersRepo.findOne({
      where: { id: dto.teacherId, schoolId },
      relations: { staffProfile: true },
    });
    if (!teacher) {
      throw new BadRequestException('Teacher not found in this school');
    }
    if (!teacher.staffProfile) {
      throw new BadRequestException('User must have a staff profile to teach');
    }

    const subject = await this.subjectsRepo.findOne({
      where: { id: dto.subjectId, schoolId },
    });
    if (!subject) {
      throw new BadRequestException('Subject not found in this school');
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

  async create(schoolId: string, dto: CreateTeacherAssignmentDto) {
    await this.assertScopedIds(schoolId, dto);

    const row = this.assignmentsRepo.create({
      teacher: { id: dto.teacherId },
      subject: { id: dto.subjectId },
      section: { id: dto.sectionId },
      academicYear: { id: dto.academicYearId },
      academicTerm: dto.academicTermId ? { id: dto.academicTermId } : null,
      role: dto.role ?? TeacherAssignmentRole.PRIMARY,
      status: RecordStatus.ACTIVE,
    });

    try {
      return await this.assignmentsRepo.save(row);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'This teacher is already assigned to this subject, section, year, and term scope',
        );
      }
      throw err;
    }
  }

  async findAllForSchool(schoolId: string, query: TeacherAssignmentsQueryDto) {
    const qb = this.assignmentsRepo
      .createQueryBuilder('assignment')
      .leftJoinAndSelect('assignment.teacher', 'teacher')
      .leftJoinAndSelect('assignment.subject', 'subject')
      .leftJoinAndSelect('assignment.section', 'section')
      .leftJoinAndSelect('section.classLevel', 'classLevel')
      .leftJoinAndSelect('assignment.academicYear', 'academicYear')
      .leftJoinAndSelect('assignment.academicTerm', 'academicTerm')
      .where('academicYear.schoolId = :schoolId', { schoolId })
      .andWhere('assignment.deletedAt IS NULL');

    if (query.academicYearId) {
      qb.andWhere('academicYear.id = :academicYearId', {
        academicYearId: query.academicYearId,
      });
    }

    if (query.search) {
      qb.andWhere(
        '(teacher.firstName ILIKE :search OR teacher.lastName ILIKE :search OR teacher.email ILIKE :search OR subject.name ILIKE :search OR section.name ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    if (query.status) {
      qb.andWhere('assignment.status = :status', { status: query.status });
    }

    return this.paginationService.paginate(qb, query, {
      defaultSortBy: 'assignment.createdAt',
    });
  }

  async findMine(schoolId: string, teacherId: string) {
    return this.assignmentsRepo.find({
      where: { teacher: { id: teacherId }, academicYear: { schoolId } },
      relations: {
        subject: true,
        section: { classLevel: true },
        academicYear: true,
        academicTerm: true,
      },
      order: { createdAt: 'DESC' },
    });
  }

  private async findOneForSchool(schoolId: string, id: string) {
    const row = await this.assignmentsRepo.findOne({
      where: { id, academicYear: { schoolId } },
      relations: {
        teacher: true,
        subject: true,
        section: true,
        academicYear: true,
        academicTerm: true,
      },
    });
    if (!row) throw new NotFoundException('Teacher assignment not found');
    return row;
  }

  async update(schoolId: string, id: string, dto: UpdateTeacherAssignmentDto) {
    const row = await this.findOneForSchool(schoolId, id);

    const merged: CreateTeacherAssignmentDto = {
      teacherId: dto.teacherId ?? row.teacher.id,
      subjectId: dto.subjectId ?? row.subject.id,
      sectionId: dto.sectionId ?? row.section.id,
      academicYearId: dto.academicYearId ?? row.academicYear.id,
      academicTermId:
        dto.academicTermId !== undefined
          ? (dto.academicTermId ?? undefined)
          : (row.academicTerm?.id ?? undefined),
      role: dto.role ?? row.role,
    };

    await this.assertScopedIds(schoolId, merged);

    row.teacher = { id: merged.teacherId } as User;
    row.subject = { id: merged.subjectId } as Subject;
    row.section = { id: merged.sectionId } as Section;
    row.academicYear = { id: merged.academicYearId } as AcademicYear;
    row.academicTerm = merged.academicTermId
      ? ({ id: merged.academicTermId } as AcademicTerm)
      : null;
    row.role = merged.role ?? TeacherAssignmentRole.PRIMARY;

    try {
      return await this.assignmentsRepo.save(row);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'This teacher is already assigned to this subject, section, year, and term scope',
        );
      }
      throw err;
    }
  }

  async remove(schoolId: string, id: string) {
    const row = await this.assignmentsRepo.findOne({
      where: { id, academicYear: { schoolId } },
    });
    if (!row) throw new NotFoundException('Teacher assignment not found');
    await this.assignmentsRepo.softDelete({ id });
    return { deleted: true };
  }
}
