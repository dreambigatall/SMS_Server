import {
  ConflictException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { IsNull, Repository } from 'typeorm';
import { Student } from './entities/student.entity';
import { AcademicYear } from '../academics/entities/academic-year.entity';
import { ClassLevel } from '../academics/entities/class-level.entity';
import { AcademicStream } from '../academics/entities/academic-stream.entity';
import { PaginationQueryDto } from '../../common/dtos/pagination.dto';
import { PaginationService } from '../../common/services/pagination.service';
import { StudentAccountsService } from './services/student-accounts.service';
import { SectionEnrollment } from '../academics/entities/section-enrollment.entity';
import { StudentAttendanceRecord } from '../academics/entities/student-attendance-record.entity';
import { AssessmentScore } from '../academics/entities/assessment-score.entity';
import { ExamScore } from '../academics/entities/exam-score.entity';
import { PublishedReportCard } from '../academics/entities/published-report-card.entity';
import { AppErrorCodes } from '../../common/errors/app-error-codes';
import { AppBadRequestException } from '../../common/errors/app-exceptions';

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(Student)
    private readonly studentsRepo: Repository<Student>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(ClassLevel)
    private readonly classLevelsRepo: Repository<ClassLevel>,
    @InjectRepository(AcademicStream)
    private readonly streamsRepo: Repository<AcademicStream>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(StudentAttendanceRecord)
    private readonly attendanceRecordsRepo: Repository<StudentAttendanceRecord>,
    @InjectRepository(AssessmentScore)
    private readonly assessmentScoresRepo: Repository<AssessmentScore>,
    @InjectRepository(ExamScore)
    private readonly examScoresRepo: Repository<ExamScore>,
    @InjectRepository(PublishedReportCard)
    private readonly publishedReportCardsRepo: Repository<PublishedReportCard>,
    private readonly paginationService: PaginationService,
    private readonly studentAccountsService: StudentAccountsService,
  ) {}

  async create(schoolId: string, createStudentDto: CreateStudentDto) {
    await this.assertEntryPlacement(schoolId, createStudentDto);

    const student = this.studentsRepo.create({
      schoolId,
      firstName: createStudentDto.firstName,
      lastName: createStudentDto.lastName,
      admissionNumber: createStudentDto.admissionNumber,
      dateOfBirth: createStudentDto.dateOfBirth,
      gender: createStudentDto.gender ?? null,
      enrollmentDate: createStudentDto.enrollmentDate ?? null,
      entryAcademicYearId: createStudentDto.entryAcademicYearId ?? null,
      entryClassLevelId: createStudentDto.entryClassLevelId ?? null,
      entryStreamId: createStudentDto.entryStreamId ?? null,
    });

    try {
      return await this.studentsRepo.save(student);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Admission number already exists in this school',
        );
      }
      throw err;
    }
  }

  async findAll(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.studentsRepo
      .createQueryBuilder('student')
      .leftJoinAndSelect('student.entryAcademicYear', 'entryAcademicYear')
      .leftJoinAndSelect('student.entryClassLevel', 'entryClassLevel')
      .leftJoinAndSelect('student.entryStream', 'entryStream')
      .where('student.schoolId = :schoolId', { schoolId })
      .andWhere('student.deletedAt IS NULL');

    if (pagination.search) {
      qb.andWhere(
        '(student.firstName ILIKE :search OR student.lastName ILIKE :search OR student.admissionNumber ILIKE :search)',
        { search: `%${pagination.search}%` },
      );
    }

    if (pagination.status) {
      qb.andWhere('student.status = :status', { status: pagination.status });
    }

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'student.createdAt',
    });
  }

  async findOne(schoolId: string, id: string) {
    return this.findActiveStudent(schoolId, id);
  }

  async update(
    schoolId: string,
    id: string,
    updateStudentDto: UpdateStudentDto,
  ) {
    const student = await this.findActiveStudent(schoolId, id);

    student.firstName = updateStudentDto.firstName ?? student.firstName;
    student.lastName = updateStudentDto.lastName ?? student.lastName;
    student.admissionNumber =
      updateStudentDto.admissionNumber ?? student.admissionNumber;
    student.dateOfBirth = updateStudentDto.dateOfBirth ?? student.dateOfBirth;
    student.gender = updateStudentDto.gender ?? student.gender ?? null;
    student.enrollmentDate =
      updateStudentDto.enrollmentDate ?? student.enrollmentDate ?? null;
    if (
      updateStudentDto.entryAcademicYearId !== undefined ||
      updateStudentDto.entryClassLevelId !== undefined ||
      updateStudentDto.entryStreamId !== undefined
    ) {
      await this.assertEntryPlacement(schoolId, {
        entryAcademicYearId:
          updateStudentDto.entryAcademicYearId ??
          student.entryAcademicYearId ??
          undefined,
        entryClassLevelId:
          updateStudentDto.entryClassLevelId ??
          student.entryClassLevelId ??
          undefined,
        entryStreamId:
          updateStudentDto.entryStreamId ?? student.entryStreamId ?? undefined,
      });
      student.entryAcademicYearId =
        updateStudentDto.entryAcademicYearId !== undefined
          ? (updateStudentDto.entryAcademicYearId ?? null)
          : student.entryAcademicYearId;
      student.entryClassLevelId =
        updateStudentDto.entryClassLevelId !== undefined
          ? (updateStudentDto.entryClassLevelId ?? null)
          : student.entryClassLevelId;
      student.entryStreamId =
        updateStudentDto.entryStreamId !== undefined
          ? (updateStudentDto.entryStreamId ?? null)
          : student.entryStreamId;
    }

    try {
      return await this.studentsRepo.save(student);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Admission number already exists in this school',
        );
      }
      throw err;
    }
  }

  async remove(schoolId: string, id: string) {
    await this.findActiveStudent(schoolId, id);
    await this.assertCanDeleteStudent(id);
    const result = await this.studentsRepo.softDelete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Student not found');
    // A deleted student must not keep a working login.
    await this.studentAccountsService.removeForDeletedStudent(schoolId, id);
    return { deleted: true };
  }

  private async findActiveStudent(schoolId: string, id: string) {
    const student = await this.studentsRepo.findOne({
      where: { id, schoolId, deletedAt: IsNull() },
      relations: {
        entryAcademicYear: true,
        entryClassLevel: true,
        entryStream: true,
      },
    });
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  private async assertEntryPlacement(
    schoolId: string,
    input: Pick<
      CreateStudentDto,
      'entryAcademicYearId' | 'entryClassLevelId' | 'entryStreamId'
    >,
  ) {
    if (input.entryAcademicYearId) {
      const year = await this.academicYearsRepo.findOne({
        where: { id: input.entryAcademicYearId, schoolId },
      });
      if (!year) {
        throw new BadRequestException('Academic year not found in this school');
      }
    }

    if (input.entryClassLevelId) {
      const classLevel = await this.classLevelsRepo.findOne({
        where: { id: input.entryClassLevelId, schoolId },
      });
      if (!classLevel) {
        throw new BadRequestException('Class level not found in this school');
      }
    }

    if (input.entryStreamId) {
      if (!input.entryClassLevelId) {
        throw new BadRequestException('Class level is required for stream');
      }
      const stream = await this.streamsRepo.findOne({
        where: {
          id: input.entryStreamId,
          schoolId,
          classLevelId: input.entryClassLevelId,
        },
      });
      if (!stream) {
        throw new BadRequestException(
          'Stream not found in this school and class level',
        );
      }
    }
  }

  private async assertCanDeleteStudent(studentId: string) {
    const checks = await Promise.all([
      this.enrollmentsRepo.count({ where: { studentId } }),
      this.attendanceRecordsRepo.count({ where: { studentId } }),
      this.assessmentScoresRepo.count({ where: { studentId } }),
      this.examScoresRepo.count({ where: { studentId } }),
      this.publishedReportCardsRepo.count({ where: { studentId } }),
    ]);
    const dependencies = [
      'section_enrollments',
      'attendance_records',
      'assessment_scores',
      'exam_scores',
      'published_report_cards',
    ].filter((_, index) => checks[index] > 0);

    if (dependencies.length) {
      throw new AppBadRequestException(
        'Student cannot be deleted because academic history exists',
        AppErrorCodes.DEPENDENCY_EXISTS,
        { dependencies },
      );
    }
  }
}
