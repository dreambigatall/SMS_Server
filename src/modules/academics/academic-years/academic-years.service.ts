import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AcademicYear } from '../entities/academic-year.entity';
import { AcademicTerm } from '../entities/academic-term.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { HomeroomAssignment } from '../entities/homeroom-assignment.entity';
import { StudentAttendanceSession } from '../entities/student-attendance-session.entity';
import { Assessment } from '../entities/assessment.entity';
import { ExamPeriod } from '../entities/exam-period.entity';
import { ExamScore } from '../entities/exam-score.entity';
import { PublishedReportCard } from '../entities/published-report-card.entity';
import { CreateAcademicYearDto } from './dto/create-academic-year.dto';
import { UpdateAcademicYearDto } from './dto/update-academic-year.dto';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import { AppBadRequestException } from '../../../common/errors/app-exceptions';

@Injectable()
export class AcademicYearsService {
  constructor(
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(AcademicTerm)
    private readonly academicTermsRepo: Repository<AcademicTerm>,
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
    @InjectRepository(ExamPeriod)
    private readonly examPeriodsRepo: Repository<ExamPeriod>,
    @InjectRepository(ExamScore)
    private readonly examScoresRepo: Repository<ExamScore>,
    @InjectRepository(PublishedReportCard)
    private readonly publishedReportCardsRepo: Repository<PublishedReportCard>,
    private readonly dataSource: DataSource,
  ) {}

  private assertDateRange(startDate: string, endDate: string) {
    if (new Date(endDate) <= new Date(startDate)) {
      throw new BadRequestException('endDate must be after startDate');
    }
  }

  async create(schoolId: string, dto: CreateAcademicYearDto) {
    this.assertDateRange(dto.startDate, dto.endDate);
    const isCurrent = dto.isCurrent ?? false;

    return this.dataSource.transaction(async (manager) => {
      if (isCurrent) {
        await manager.update(AcademicYear, { schoolId }, { isCurrent: false });
      }
      const row = manager.create(AcademicYear, {
        schoolId,
        name: dto.name,
        startDate: dto.startDate,
        endDate: dto.endDate,
        isCurrent,
        status: RecordStatus.ACTIVE,
      });
      return manager.save(row);
    });
  }

  async findAll(schoolId: string) {
    return this.academicYearsRepo.find({
      where: { schoolId },
      order: { startDate: 'DESC' },
    });
  }

  async findOne(schoolId: string, id: string) {
    const row = await this.academicYearsRepo.findOne({
      where: { id, schoolId },
    });
    if (!row) throw new NotFoundException('Academic year not found');
    return row;
  }

  async update(schoolId: string, id: string, dto: UpdateAcademicYearDto) {
    const row = await this.academicYearsRepo.findOne({
      where: { id, schoolId },
    });
    if (!row) throw new NotFoundException('Academic year not found');

    const start = dto.startDate ?? row.startDate;
    const end = dto.endDate ?? row.endDate;
    this.assertDateRange(start, end);

    const nextCurrent = dto.isCurrent ?? row.isCurrent;

    return this.dataSource.transaction(async (manager) => {
      if (nextCurrent) {
        await manager
          .createQueryBuilder()
          .update(AcademicYear)
          .set({ isCurrent: false })
          .where('schoolId = :schoolId', { schoolId })
          .andWhere('id != :id', { id })
          .execute();
      }

      row.name = dto.name ?? row.name;
      row.startDate = dto.startDate ?? row.startDate;
      row.endDate = dto.endDate ?? row.endDate;
      row.isCurrent = nextCurrent;
      return manager.save(row);
    });
  }

  async remove(schoolId: string, id: string) {
    await this.findOne(schoolId, id);
    await this.assertCanDeleteAcademicYear(id);
    const result = await this.academicYearsRepo.softDelete({ id, schoolId });
    if (!result.affected)
      throw new NotFoundException('Academic year not found');
    return { deleted: true };
  }

  private async assertCanDeleteAcademicYear(academicYearId: string) {
    const checks = await Promise.all([
      this.academicTermsRepo.count({ where: { academicYearId } }),
      this.enrollmentsRepo.count({ where: { academicYearId } }),
      this.teacherAssignmentsRepo.count({
        where: { academicYear: { id: academicYearId } },
      }),
      this.homeroomAssignmentsRepo.count({ where: { academicYearId } }),
      this.attendanceSessionsRepo.count({ where: { academicYearId } }),
      this.assessmentsRepo.count({ where: { academicYearId } }),
      this.examPeriodsRepo.count({ where: { academicYearId } }),
      this.examScoresRepo.count({ where: { academicYearId } }),
      this.publishedReportCardsRepo.count({ where: { academicYearId } }),
    ]);
    const dependencies = [
      'academic_terms',
      'section_enrollments',
      'teacher_assignments',
      'homeroom_assignments',
      'attendance_sessions',
      'assessments',
      'exam_periods',
      'exam_scores',
      'published_report_cards',
    ].filter((_, index) => checks[index] > 0);

    if (dependencies.length) {
      throw new AppBadRequestException(
        'Academic year cannot be deleted because dependent academic records exist',
        AppErrorCodes.DEPENDENCY_EXISTS,
        { dependencies },
      );
    }
  }
}
