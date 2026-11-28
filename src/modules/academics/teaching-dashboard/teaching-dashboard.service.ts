import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ExamPeriod } from '../entities/exam-period.entity';
import { StudentAttendanceRecord } from '../entities/student-attendance-record.entity';
import { StudentAttendanceSession } from '../entities/student-attendance-session.entity';
import { AttendanceSessionStatus } from '../attendance/enums/attendance-session-status.enum';
import { StudentAttendanceService } from '../attendance/student-attendance.service';
import { ExamPeriodStatus } from '../exams/enums/exam-period-status.enum';
import { ExamsService } from '../exams/exams.service';
import { GradebookService } from '../gradebook/gradebook.service';
import { TeachingDashboardQueryDto } from './dto/teaching-dashboard-query.dto';

@Injectable()
export class TeachingDashboardService {
  constructor(
    private readonly studentAttendanceService: StudentAttendanceService,
    private readonly gradebookService: GradebookService,
    private readonly examsService: ExamsService,
    @InjectRepository(StudentAttendanceSession)
    private readonly attendanceSessionsRepo: Repository<StudentAttendanceSession>,
    @InjectRepository(StudentAttendanceRecord)
    private readonly attendanceRecordsRepo: Repository<StudentAttendanceRecord>,
    @InjectRepository(ExamPeriod)
    private readonly examPeriodsRepo: Repository<ExamPeriod>,
  ) {}

  async getDashboard(user: CurrentUser, query: TeachingDashboardQueryDto) {
    const date = query.date ?? new Date().toISOString().slice(0, 10);
    const sections = await this.studentAttendanceService.findMySections(
      user,
      query.academicYearId,
    );

    const attendanceSections = await Promise.all(
      sections.map(async (row) => {
        const sectionId = String(row.sectionId);
        const academicYearId = String(row.academicYearId);
        const academicTermId =
          row.academicTermId === null || row.academicTermId === undefined
            ? null
            : String(row.academicTermId);

        const session = await this.attendanceSessionsRepo.findOne({
          where: {
            schoolId: user.schoolId,
            sectionId,
            academicYearId,
            academicTermId: academicTermId ?? IsNull(),
            attendanceDate: date,
          },
        });

        const rosterCount = await this.studentAttendanceService.countRoster(
          user.schoolId,
          sectionId,
          academicYearId,
        );
        const markedCount = session
          ? await this.attendanceRecordsRepo.count({
              where: { sessionId: session.id },
            })
          : 0;

        const sessionStatus = session
          ? String(session.status)
          : AttendanceSessionStatus.DRAFT;
        const isLocked = sessionStatus === AttendanceSessionStatus.LOCKED;
        const status = !session
          ? 'NOT_STARTED'
          : markedCount >= rosterCount && rosterCount > 0
            ? sessionStatus
            : sessionStatus === AttendanceSessionStatus.DRAFT
              ? 'DRAFT'
              : sessionStatus;

        const canTakeAttendance =
          user.permissions?.includes('take_attendance') ||
          user.permissions?.includes('manage_attendance') ||
          row.responsibility === 'HOMEROOM';

        return {
          sectionId,
          academicYearId,
          academicTermId,
          responsibility: row.responsibility,
          section: row.section,
          academicYear: row.academicYear,
          status,
          rosterCount,
          markedCount,
          missingCount: Math.max(rosterCount - markedCount, 0),
          canEdit: canTakeAttendance && !isLocked,
          meta:
            rosterCount === 0
              ? {
                  rosterEmpty: true,
                  hint: 'No students enrolled for this section and year. Check enrollments.',
                }
              : { rosterEmpty: false, hint: null },
        };
      }),
    );

    const [pendingAssessments, openExamPeriods] = await Promise.all([
      this.gradebookService.findPendingAssessments(user, query.academicYearId),
      this.loadOpenExamSummaries(user, query.academicYearId),
    ]);

    return {
      date,
      academicYearId: query.academicYearId ?? null,
      attendance: { sections: attendanceSections },
      gradebook: { pendingAssessments },
      exams: { openPeriods: openExamPeriods },
    };
  }

  private async loadOpenExamSummaries(
    user: CurrentUser,
    academicYearId?: string,
  ) {
    const periods = await this.examPeriodsRepo.find({
      where: {
        schoolId: user.schoolId,
        examStatus: In([ExamPeriodStatus.OPEN, ExamPeriodStatus.DRAFT]),
        ...(academicYearId ? { academicYearId } : {}),
      },
      order: { startDate: 'DESC', createdAt: 'DESC' },
    });

    const summaries = await Promise.all(
      periods.map(async (period) => {
        const missing = await this.examsService.getMissingScores(user, period.id, {});
        return {
          examPeriodId: period.id,
          name: period.name,
          academicYearId: period.academicYearId,
          academicTermId: period.academicTermId ?? null,
          examStatus: period.examStatus,
          incompleteGrids: missing.summary.incompleteGrids,
          missingScoreCount: missing.summary.totalMissing,
        };
      }),
    );

    return summaries.filter(
      (row) => row.incompleteGrids > 0 || row.missingScoreCount > 0,
    );
  }
}
