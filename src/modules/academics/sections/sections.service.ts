import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Section } from '../entities/section.entity';
import { ClassLevel } from '../entities/class-level.entity';
import { AcademicStream } from '../entities/academic-stream.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { HomeroomAssignment } from '../entities/homeroom-assignment.entity';
import { StudentAttendanceSession } from '../entities/student-attendance-session.entity';
import { Assessment } from '../entities/assessment.entity';
import { ExamPeriodSection } from '../entities/exam-period-section.entity';
import { ExamScore } from '../entities/exam-score.entity';
import { PublishedReportCard } from '../entities/published-report-card.entity';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import { AppBadRequestException } from '../../../common/errors/app-exceptions';
import { PaginationService } from '../../../common/services/pagination.service';
import { SectionsQueryDto } from './dto/sections-query.dto';

@Injectable()
export class SectionsService {
  constructor(
    @InjectRepository(Section)
    private readonly sectionsRepo: Repository<Section>,
    @InjectRepository(ClassLevel)
    private readonly classLevelsRepo: Repository<ClassLevel>,
    @InjectRepository(AcademicStream)
    private readonly streamsRepo: Repository<AcademicStream>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(TeacherAssignment)
    private readonly teacherAssignmentsRepo: Repository<TeacherAssignment>,
    @InjectRepository(HomeroomAssignment)
    private readonly homeroomAssignmentsRepo: Repository<HomeroomAssignment>,
    @InjectRepository(StudentAttendanceSession)
    private readonly attendanceSessionsRepo: Repository<StudentAttendanceSession>,
    @InjectRepository(Assessment)
    private readonly assessmentsRepo: Repository<Assessment>,
    @InjectRepository(ExamPeriodSection)
    private readonly examPeriodSectionsRepo: Repository<ExamPeriodSection>,
    @InjectRepository(ExamScore)
    private readonly examScoresRepo: Repository<ExamScore>,
    @InjectRepository(PublishedReportCard)
    private readonly publishedReportCardsRepo: Repository<PublishedReportCard>,
    private readonly paginationService: PaginationService,
  ) {}

  private async resolveClassLevelOrThrow(
    schoolId: string,
    classLevelId: string,
  ) {
    const cl = await this.classLevelsRepo.findOne({
      where: { id: classLevelId, schoolId },
    });
    if (!cl)
      throw new BadRequestException('Class level not found in this school');
    return cl;
  }

  private async resolveStreamOrThrow(
    schoolId: string,
    classLevelId: string,
    streamId: string,
  ) {
    const stream = await this.streamsRepo.findOne({
      where: { id: streamId, schoolId, classLevelId },
    });
    if (!stream) {
      throw new BadRequestException(
        'Stream not found in this school and class level',
      );
    }
    return stream;
  }

  async create(schoolId: string, dto: CreateSectionDto) {
    const cl = await this.resolveClassLevelOrThrow(schoolId, dto.classLevelId);
    const stream = dto.streamId
      ? await this.resolveStreamOrThrow(schoolId, cl.id, dto.streamId)
      : null;
    const row = this.sectionsRepo.create({
      schoolId: cl.schoolId,
      classLevelId: cl.id,
      streamId: stream?.id ?? null,
      name: dto.name,
      roomNumber: dto.roomNumber ?? null,
      status: RecordStatus.ACTIVE,
    });
    return this.sectionsRepo.save(row);
  }

  async findAll(schoolId: string, pagination: SectionsQueryDto = {}) {
    const qb = this.sectionsRepo
      .createQueryBuilder('section')
      .leftJoinAndSelect('section.classLevel', 'classLevel')
      .leftJoinAndSelect('section.stream', 'stream')
      .where('section.schoolId = :schoolId', { schoolId })
      .andWhere('section.deletedAt IS NULL');

    if (pagination.classLevelId) {
      qb.andWhere('section.classLevelId = :classLevelId', {
        classLevelId: pagination.classLevelId,
      });
    }

    if (pagination.search) {
      qb.andWhere(
        '(section.name ILIKE :search OR section.roomNumber ILIKE :search OR classLevel.name ILIKE :search OR stream.name ILIKE :search)',
        { search: `%${pagination.search}%` },
      );
    }

    if (pagination.status) {
      qb.andWhere('section.status = :status', { status: pagination.status });
    }

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'section.name',
    });
  }

  async findOne(schoolId: string, id: string) {
    const row = await this.sectionsRepo.findOne({
      where: { id, schoolId },
      relations: { classLevel: true, stream: true },
    });
    if (!row) throw new NotFoundException('Section not found');
    return row;
  }

  async update(schoolId: string, id: string, dto: UpdateSectionDto) {
    const row = await this.sectionsRepo.findOne({ where: { id, schoolId } });
    if (!row) throw new NotFoundException('Section not found');

    if (dto.classLevelId && dto.classLevelId !== row.classLevelId) {
      const cl = await this.resolveClassLevelOrThrow(
        schoolId,
        dto.classLevelId,
      );
      row.classLevelId = cl.id;
      row.schoolId = cl.schoolId;
    }

    if (dto.streamId !== undefined) {
      if (dto.streamId) {
        const stream = await this.resolveStreamOrThrow(
          schoolId,
          row.classLevelId,
          dto.streamId,
        );
        row.streamId = stream.id;
      } else {
        row.streamId = null;
      }
    }

    row.name = dto.name ?? row.name;
    row.roomNumber =
      dto.roomNumber !== undefined ? (dto.roomNumber ?? null) : row.roomNumber;

    return this.sectionsRepo.save(row);
  }

  async remove(schoolId: string, id: string) {
    await this.findOne(schoolId, id);
    await this.assertCanDeleteSection(id);
    const result = await this.sectionsRepo.softDelete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Section not found');
    return { deleted: true };
  }

  private async assertCanDeleteSection(sectionId: string) {
    const checks = await Promise.all([
      this.enrollmentsRepo.count({ where: { sectionId } }),
      this.teacherAssignmentsRepo.count({
        where: { section: { id: sectionId } },
      }),
      this.homeroomAssignmentsRepo.count({ where: { sectionId } }),
      this.attendanceSessionsRepo.count({ where: { sectionId } }),
      this.assessmentsRepo.count({ where: { sectionId } }),
      this.examPeriodSectionsRepo.count({ where: { sectionId } }),
      this.examScoresRepo.count({ where: { sectionId } }),
      this.publishedReportCardsRepo.count({ where: { sectionId } }),
    ]);
    const dependencies = [
      'section_enrollments',
      'teacher_assignments',
      'homeroom_assignments',
      'attendance_sessions',
      'assessments',
      'exam_period_sections',
      'exam_scores',
      'published_report_cards',
    ].filter((_, index) => checks[index] > 0);

    if (dependencies.length) {
      throw new AppBadRequestException(
        'Section cannot be deleted because dependent academic records exist',
        AppErrorCodes.DEPENDENCY_EXISTS,
        { dependencies },
      );
    }
  }
}
