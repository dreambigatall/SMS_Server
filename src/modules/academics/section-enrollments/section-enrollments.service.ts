import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { Section } from '../entities/section.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { ClassLevel } from '../entities/class-level.entity';
import { AcademicStream } from '../entities/academic-stream.entity';
import { Student } from '../../students/entities/student.entity';
import { BulkSectionEnrollmentDto } from './dto/bulk-section-enrollment.dto';
import { UnassignedStudentsQueryDto } from './dto/unassigned-students-query.dto';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { assertNoDependencies } from '../../../common/database/dependency-checks';

@Injectable()
export class SectionEnrollmentsService {
  constructor(
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(Section)
    private readonly sectionsRepo: Repository<Section>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(ClassLevel)
    private readonly classLevelsRepo: Repository<ClassLevel>,
    @InjectRepository(AcademicStream)
    private readonly streamsRepo: Repository<AcademicStream>,
    @InjectRepository(Student)
    private readonly studentsRepo: Repository<Student>,
    private readonly dataSource: DataSource,
  ) {}

  private async assertSectionAndYear(
    schoolId: string,
    sectionId: string,
    yearId: string,
  ) {
    const section = await this.sectionsRepo.findOne({
      where: { id: sectionId, schoolId },
    });
    if (!section) {
      throw new BadRequestException('Section not found in this school');
    }
    const year = await this.academicYearsRepo.findOne({
      where: { id: yearId, schoolId },
    });
    if (!year) {
      throw new BadRequestException('Academic year not found in this school');
    }
    return { section, year };
  }

  async bulkEnroll(schoolId: string, dto: BulkSectionEnrollmentDto) {
    const { section } = await this.assertSectionAndYear(
      schoolId,
      dto.sectionId,
      dto.academicYearId,
    );

    const uniqueIds = [...new Set(dto.studentIds)];
    const students = await this.studentsRepo.find({
      where: { id: In(uniqueIds), schoolId },
    });
    if (students.length !== uniqueIds.length) {
      throw new BadRequestException(
        'One or more students were not found in this school',
      );
    }
    const invalidStudents = students.filter(
      (student) =>
        student.entryAcademicYearId !== dto.academicYearId ||
        student.entryClassLevelId !== section.classLevelId ||
        (section.streamId &&
          student.entryStreamId &&
          student.entryStreamId !== section.streamId),
    );
    if (invalidStudents.length) {
      throw new BadRequestException(
        'One or more students do not match the selected academic year, class level, or stream',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const saved: SectionEnrollment[] = [];
      for (const studentId of uniqueIds) {
        let row = await manager.findOne(SectionEnrollment, {
          where: { studentId, academicYearId: dto.academicYearId },
        });
        if (row) {
          row.sectionId = dto.sectionId;
          row.schoolId = schoolId;
          row.status = RecordStatus.ACTIVE;
        } else {
          row = manager.create(SectionEnrollment, {
            schoolId,
            studentId,
            sectionId: dto.sectionId,
            academicYearId: dto.academicYearId,
            status: RecordStatus.ACTIVE,
          });
        }
        saved.push(await manager.save(row));
      }
      return { count: saved.length, enrollments: saved };
    });
  }

  async findBySectionAndYear(
    schoolId: string,
    sectionId: string,
    academicYearId: string,
  ) {
    await this.assertSectionAndYear(schoolId, sectionId, academicYearId);
    return this.enrollmentsRepo.find({
      where: { schoolId, sectionId, academicYearId },
      relations: { student: true },
      order: { createdAt: 'ASC' },
    });
  }

  async findUnassignedStudents(
    schoolId: string,
    query: UnassignedStudentsQueryDto,
  ) {
    const academicYear = await this.academicYearsRepo.findOne({
      where: { id: query.academicYearId, schoolId },
    });
    if (!academicYear) {
      throw new BadRequestException('Academic year not found in this school');
    }

    const classLevel = await this.classLevelsRepo.findOne({
      where: { id: query.classLevelId, schoolId },
    });
    if (!classLevel) {
      throw new BadRequestException('Class level not found in this school');
    }

    if (query.streamId) {
      const stream = await this.streamsRepo.findOne({
        where: {
          id: query.streamId,
          schoolId,
          classLevelId: query.classLevelId,
        },
      });
      if (!stream) {
        throw new BadRequestException(
          'Stream not found in this school and class level',
        );
      }
    }

    const qb = this.studentsRepo
      .createQueryBuilder('student')
      .leftJoin(
        SectionEnrollment,
        'enrollment',
        'enrollment.studentId = student.id AND enrollment.academicYearId = :academicYearId AND enrollment.deletedAt IS NULL',
        { academicYearId: query.academicYearId },
      )
      .leftJoinAndSelect('student.entryAcademicYear', 'entryAcademicYear')
      .leftJoinAndSelect('student.entryClassLevel', 'entryClassLevel')
      .leftJoinAndSelect('student.entryStream', 'entryStream')
      .where('student.schoolId = :schoolId', { schoolId })
      .andWhere('student.deletedAt IS NULL')
      .andWhere('student.entryAcademicYearId = :academicYearId', {
        academicYearId: query.academicYearId,
      })
      .andWhere('student.entryClassLevelId = :classLevelId', {
        classLevelId: query.classLevelId,
      })
      .andWhere('enrollment.id IS NULL')
      .orderBy('student.firstName', 'ASC')
      .addOrderBy('student.lastName', 'ASC');

    if (query.streamId) {
      qb.andWhere('student.entryStreamId = :streamId', {
        streamId: query.streamId,
      });
    }

    return qb.getMany();
  }

  async remove(schoolId: string, id: string) {
    const row = await this.enrollmentsRepo.findOne({ where: { id, schoolId } });
    if (!row) throw new NotFoundException('Enrollment not found');

    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'attendance_records',
          table: 'student_attendance_records',
          where: `
            "studentId" = $1
            AND "deletedAt" IS NULL
            AND "sessionId" IN (
              SELECT "id"
              FROM "student_attendance_sessions"
              WHERE "sectionId" = $2
                AND "academicYearId" = $3
                AND "deletedAt" IS NULL
            )
          `,
          params: [row.studentId, row.sectionId, row.academicYearId],
        },
        {
          name: 'assessment_scores',
          table: 'assessment_scores',
          where: `
            "studentId" = $1
            AND "deletedAt" IS NULL
            AND "assessmentId" IN (
              SELECT "id"
              FROM "assessments"
              WHERE "sectionId" = $2
                AND "academicYearId" = $3
                AND "deletedAt" IS NULL
            )
          `,
          params: [row.studentId, row.sectionId, row.academicYearId],
        },
        {
          name: 'exam_scores',
          table: 'exam_scores',
          where: `
            "studentId" = $1
            AND "sectionId" = $2
            AND "academicYearId" = $3
            AND "deletedAt" IS NULL
          `,
          params: [row.studentId, row.sectionId, row.academicYearId],
        },
        {
          name: 'published_report_cards',
          table: 'published_report_cards',
          where: `
            "studentId" = $1
            AND "sectionId" = $2
            AND "academicYearId" = $3
            AND "deletedAt" IS NULL
          `,
          params: [row.studentId, row.sectionId, row.academicYearId],
        },
      ],
      'Enrollment cannot be deleted because academic history exists for this student in this section',
    );

    const result = await this.enrollmentsRepo.softDelete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Enrollment not found');
    return { deleted: true };
  }
}
