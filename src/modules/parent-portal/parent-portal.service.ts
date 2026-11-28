import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, IsNull, Repository } from 'typeorm';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { ParentProfile } from '../users/entities/parent-profile.entity';
import { SectionEnrollment } from '../academics/entities/section-enrollment.entity';
import { StudentAttendanceRecord } from '../academics/entities/student-attendance-record.entity';
import { StudentAttendanceAlert } from '../academics/entities/student-attendance-alert.entity';
import { AcademicYear } from '../academics/entities/academic-year.entity';
import { PublishedReportCard } from '../academics/entities/published-report-card.entity';
import { ReportCardStatus } from '../academics/report-cards/enums/report-card-status.enum';
import {
  ParentAttendanceQueryDto,
  ParentReportCardsQueryDto,
} from './dto/parent-portal-query.dto';
import { ParentAlertsQueryDto } from './dto/parent-alerts-query.dto';

@Injectable()
export class ParentPortalService {
  constructor(
    @InjectRepository(ParentProfile)
    private readonly parentProfilesRepo: Repository<ParentProfile>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(StudentAttendanceRecord)
    private readonly attendanceRecordsRepo: Repository<StudentAttendanceRecord>,
    @InjectRepository(StudentAttendanceAlert)
    private readonly alertsRepo: Repository<StudentAttendanceAlert>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(PublishedReportCard)
    private readonly publishedReportCardsRepo: Repository<PublishedReportCard>,
  ) {}

  async listChildren(user: CurrentUser) {
    const profile = await this.getParentProfileOrThrow(user);
    return (profile.students ?? []).map((student) => ({
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
    }));
  }

  async listChildEnrollments(user: CurrentUser, studentId: string) {
    await this.assertLinkedToStudent(user, studentId);

    const enrollments = await this.enrollmentsRepo.find({
      where: { schoolId: user.schoolId, studentId },
      relations: {
        academicYear: true,
        section: { classLevel: true, stream: true },
      },
      order: { academicYear: { startDate: 'DESC' } },
    });

    return enrollments.map((enrollment) => ({
      id: enrollment.id,
      academicYearId: enrollment.academicYearId,
      academicYear: enrollment.academicYear,
      section: enrollment.section,
    }));
  }

  async getChildAttendance(
    user: CurrentUser,
    studentId: string,
    query: ParentAttendanceQueryDto,
  ) {
    await this.assertLinkedToStudent(user, studentId);

    const enrollment = await this.enrollmentsRepo.findOne({
      where: {
        schoolId: user.schoolId,
        studentId,
        academicYearId: query.academicYearId,
      },
      relations: {
        section: { classLevel: true, stream: true },
        student: true,
      },
    });
    if (!enrollment) {
      throw new NotFoundException('Student enrollment not found for this year');
    }

    const records = await this.attendanceRecordsRepo.find({
      where: {
        studentId,
        session: {
          schoolId: user.schoolId,
          academicYearId: query.academicYearId,
          attendanceDate: Between(query.dateFrom, query.dateTo),
        },
      },
      relations: { session: true },
      order: { session: { attendanceDate: 'ASC' } },
    });

    const totals = {
      PRESENT: 0,
      ABSENT: 0,
      LATE: 0,
      EXCUSED: 0,
    };
    for (const record of records) {
      totals[record.attendanceStatus] += 1;
    }

    return {
      student: {
        id: enrollment.student.id,
        firstName: enrollment.student.firstName,
        lastName: enrollment.student.lastName,
        admissionNumber: enrollment.student.admissionNumber,
      },
      section: enrollment.section,
      academicYearId: query.academicYearId,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      totals,
      records: records.map((record) => ({
        id: record.id,
        attendanceStatus: record.attendanceStatus,
        note: record.note ?? null,
        attendanceDate: record.session.attendanceDate,
      })),
    };
  }

  async listReportCards(
    user: CurrentUser,
    studentId: string,
    query: ParentReportCardsQueryDto,
  ) {
    await this.assertLinkedToStudent(user, studentId);

    const reports = await this.publishedReportCardsRepo.find({
      where: {
        schoolId: user.schoolId,
        studentId,
        reportStatus: In([
          ReportCardStatus.PUBLISHED,
          ReportCardStatus.LOCKED,
        ]),
        ...(query.academicYearId
          ? { academicYearId: query.academicYearId }
          : {}),
        ...(query.academicTermId !== undefined
          ? { academicTermId: query.academicTermId ?? IsNull() }
          : {}),
      },
      relations: {
        academicYear: true,
        academicTerm: true,
        section: { classLevel: true, stream: true },
      },
      order: { publishedAt: 'DESC' },
    });

    return reports.map((report) => ({
      id: report.id,
      reportStatus: report.reportStatus,
      academicYear: report.academicYear,
      academicTerm: report.academicTerm ?? null,
      section: report.section,
      averageScore: report.averageScore ?? null,
      isComplete: report.isComplete,
      publishedAt: report.publishedAt,
      lockedAt: report.lockedAt ?? null,
    }));
  }

  async getPublishedReportCard(
    user: CurrentUser,
    studentId: string,
    query: ParentReportCardsQueryDto,
  ) {
    await this.assertLinkedToStudent(user, studentId);
    if (!query.academicYearId) {
      throw new NotFoundException('academicYearId is required');
    }

    const report = await this.publishedReportCardsRepo.findOne({
      where: {
        schoolId: user.schoolId,
        studentId,
        academicYearId: query.academicYearId,
        academicTermId: query.academicTermId ?? IsNull(),
        reportStatus: In([
          ReportCardStatus.PUBLISHED,
          ReportCardStatus.LOCKED,
        ]),
      },
      relations: {
        student: true,
        section: { classLevel: true, stream: true },
        academicYear: true,
        academicTerm: true,
      },
    });
    if (!report) throw new NotFoundException('Published report card not found');

    return {
      id: report.id,
      reportStatus: report.reportStatus,
      student: {
        id: report.student.id,
        firstName: report.student.firstName,
        lastName: report.student.lastName,
        admissionNumber: report.student.admissionNumber,
      },
      section: report.section,
      academicYear: report.academicYear,
      academicTerm: report.academicTerm ?? null,
      averageScore: report.averageScore ?? null,
      isComplete: report.isComplete,
      publishedAt: report.publishedAt,
      lockedAt: report.lockedAt ?? null,
      snapshot: report.snapshot,
    };
  }

  async listAlerts(
    user: CurrentUser,
    query: ParentAlertsQueryDto,
    scopedStudentId?: string,
  ) {
    const profile = await this.getParentProfileOrThrow(user);
    if (scopedStudentId) {
      await this.assertLinkedToStudent(user, scopedStudentId);
    } else if (query.studentId) {
      await this.assertLinkedToStudent(user, query.studentId);
    }

    const studentFilter = scopedStudentId ?? query.studentId;
    const qb = this.alertsRepo
      .createQueryBuilder('alert')
      .innerJoinAndSelect('alert.student', 'student')
      .innerJoinAndSelect('alert.attendanceRecord', 'record')
      .innerJoinAndSelect('record.session', 'session')
      .leftJoinAndSelect('session.section', 'section')
      .where('alert.parentProfileId = :parentProfileId', {
        parentProfileId: profile.id,
      })
      .orderBy('alert.createdAt', 'DESC')
      .take(query.limit ?? 50);

    if (studentFilter) {
      qb.andWhere('alert.studentId = :studentId', { studentId: studentFilter });
    }
    if (query.unreadOnly) {
      qb.andWhere('alert.viewedAt IS NULL');
    }

    const alerts = await qb.getMany();
    return alerts.map((alert) => this.toAlertView(alert));
  }

  async markAlertViewed(user: CurrentUser, alertId: string) {
    const profile = await this.getParentProfileOrThrow(user);
    const alert = await this.alertsRepo.findOne({
      where: { id: alertId, parentProfileId: profile.id },
    });
    if (!alert) throw new NotFoundException('Alert not found');

    if (!alert.viewedAt) {
      alert.viewedAt = new Date();
      await this.alertsRepo.save(alert);
    }

    return {
      id: alert.id,
      viewedAt: alert.viewedAt,
    };
  }

  async getChildOverview(user: CurrentUser, studentId: string) {
    await this.assertLinkedToStudent(user, studentId);
    const profile = await this.getParentProfileOrThrow(user);

    const unreadAlertCount = await this.alertsRepo.count({
      where: {
        parentProfileId: profile.id,
        studentId,
        viewedAt: IsNull(),
      },
    });

    const currentYear = await this.academicYearsRepo.findOne({
      where: { schoolId: user.schoolId, isCurrent: true },
    });

    let enrollment: SectionEnrollment | null = null;
    let monthAttendance: {
      dateFrom: string;
      dateTo: string;
      totals: {
        PRESENT: number;
        ABSENT: number;
        LATE: number;
        EXCUSED: number;
      };
    } | null = null;

    if (currentYear) {
      enrollment = await this.enrollmentsRepo.findOne({
        where: {
          schoolId: user.schoolId,
          studentId,
          academicYearId: currentYear.id,
        },
        relations: { section: { classLevel: true, stream: true } },
      });

      const dateTo = this.toDateString(new Date());
      const dateFrom = this.toDateString(
        new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
      );

      const records = await this.attendanceRecordsRepo.find({
        where: {
          studentId,
          session: {
            schoolId: user.schoolId,
            academicYearId: currentYear.id,
            attendanceDate: Between(dateFrom, dateTo),
          },
        },
      });

      const totals = {
        PRESENT: 0,
        ABSENT: 0,
        LATE: 0,
        EXCUSED: 0,
      };
      for (const record of records) {
        totals[record.attendanceStatus] += 1;
      }
      monthAttendance = { dateFrom, dateTo, totals };
    }

    const latestReportCard = await this.publishedReportCardsRepo.findOne({
      where: {
        schoolId: user.schoolId,
        studentId,
        reportStatus: In([
          ReportCardStatus.PUBLISHED,
          ReportCardStatus.LOCKED,
        ]),
      },
      relations: { academicYear: true, academicTerm: true, section: true },
      order: { publishedAt: 'DESC' },
    });

    return {
      studentId,
      unreadAlertCount,
      currentEnrollment: enrollment
        ? {
            academicYearId: enrollment.academicYearId,
            section: enrollment.section,
          }
        : null,
      monthAttendance,
      latestReportCard: latestReportCard
        ? {
            id: latestReportCard.id,
            reportStatus: latestReportCard.reportStatus,
            academicYear: latestReportCard.academicYear,
            academicTerm: latestReportCard.academicTerm ?? null,
            section: latestReportCard.section,
            averageScore: latestReportCard.averageScore ?? null,
            publishedAt: latestReportCard.publishedAt,
          }
        : null,
    };
  }

  private toAlertView(alert: StudentAttendanceAlert) {
    const session = alert.attendanceRecord?.session;
    return {
      id: alert.id,
      alertStatus: alert.alertStatus,
      viewedAt: alert.viewedAt ?? null,
      sentAt: alert.sentAt ?? null,
      createdAt: alert.createdAt,
      student: alert.student
        ? {
            id: alert.student.id,
            firstName: alert.student.firstName,
            lastName: alert.student.lastName,
            admissionNumber: alert.student.admissionNumber,
          }
        : { id: alert.studentId },
      attendanceDate: session?.attendanceDate ?? null,
      sectionName: session?.section?.name ?? null,
      note: alert.attendanceRecord?.note ?? null,
    };
  }

  private toDateString(date: Date) {
    return date.toISOString().slice(0, 10);
  }

  private async getParentProfileOrThrow(user: CurrentUser) {
    const profile = await this.parentProfilesRepo.findOne({
      where: { userId: user.userId, deletedAt: IsNull() },
      relations: { students: true },
    });
    if (!profile) {
      throw new NotFoundException('Parent profile not found');
    }
    return profile;
  }

  private async assertLinkedToStudent(user: CurrentUser, studentId: string) {
    const profile = await this.getParentProfileOrThrow(user);
    const linked = profile.students?.some((student) => student.id === studentId);
    if (!linked) {
      throw new ForbiddenException('You are not linked to this student');
    }
  }
}
