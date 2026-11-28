import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Between,
  DataSource,
  EntityManager,
  In,
  IsNull,
  Repository,
} from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ParentProfile } from '../../users/entities/parent-profile.entity';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { HomeroomAssignment } from '../entities/homeroom-assignment.entity';
import { Section } from '../entities/section.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { StudentAttendanceAlert } from '../entities/student-attendance-alert.entity';
import { StudentAttendanceAuditLog } from '../entities/student-attendance-audit-log.entity';
import { StudentAttendanceRecord } from '../entities/student-attendance-record.entity';
import { StudentAttendanceSession } from '../entities/student-attendance-session.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { SaveStudentAttendanceDto } from './dto/save-student-attendance.dto';
import { MarkAllPresentDto } from './dto/mark-all-present.dto';
import { LockStudentAttendanceDto } from './dto/lock-student-attendance.dto';
import {
  AttendanceAuditQueryDto,
  SectionAttendanceReportQueryDto,
  StudentAttendanceReportQueryDto,
} from './dto/attendance-report-query.dto';
import { StudentAttendanceQueryDto } from './dto/student-attendance-query.dto';
import { AttendanceAuditAction } from './enums/attendance-audit-action.enum';
import { AttendanceSessionStatus } from './enums/attendance-session-status.enum';
import { AttendanceAlertStatus } from './enums/attendance-alert-status.enum';
import { StudentAttendanceStatus } from './enums/student-attendance-status.enum';

@Injectable()
export class StudentAttendanceService {
  constructor(
    @InjectRepository(StudentAttendanceSession)
    private readonly sessionsRepo: Repository<StudentAttendanceSession>,
    @InjectRepository(StudentAttendanceRecord)
    private readonly recordsRepo: Repository<StudentAttendanceRecord>,
    @InjectRepository(StudentAttendanceAlert)
    private readonly alertsRepo: Repository<StudentAttendanceAlert>,
    @InjectRepository(StudentAttendanceAuditLog)
    private readonly auditLogsRepo: Repository<StudentAttendanceAuditLog>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(Section)
    private readonly sectionsRepo: Repository<Section>,
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(AcademicTerm)
    private readonly academicTermsRepo: Repository<AcademicTerm>,
    @InjectRepository(HomeroomAssignment)
    private readonly homeroomAssignmentsRepo: Repository<HomeroomAssignment>,
    @InjectRepository(TeacherAssignment)
    private readonly teacherAssignmentsRepo: Repository<TeacherAssignment>,
    private readonly dataSource: DataSource,
  ) {}

  async findMySections(user: CurrentUser, academicYearId?: string) {
    if (user.permissions?.includes('manage_attendance')) {
      return this.findManageableSections(user.schoolId, academicYearId);
    }

    const [homerooms, teachingAssignments] = await Promise.all([
      this.homeroomAssignmentsRepo.find({
        where: {
          schoolId: user.schoolId,
          teacherId: user.userId,
          ...(academicYearId ? { academicYearId } : {}),
        },
        relations: {
          section: { classLevel: true, stream: true },
          academicYear: true,
        },
      }),
      this.teacherAssignmentsRepo.find({
        where: {
          teacher: { id: user.userId, schoolId: user.schoolId },
          ...(academicYearId
            ? { academicYear: { id: academicYearId, schoolId: user.schoolId } }
            : { academicYear: { schoolId: user.schoolId } }),
        },
        relations: {
          section: { classLevel: true, stream: true },
          subject: true,
          academicYear: true,
        },
      }),
    ]);

    const bySectionYear = new Map<string, Record<string, unknown>>();
    for (const row of homerooms) {
      bySectionYear.set(`${row.sectionId}:${row.academicYearId}`, {
        section: row.section,
        academicYear: row.academicYear,
        sectionId: row.sectionId,
        academicYearId: row.academicYearId,
        academicTermId: row.academicTermId ?? null,
        responsibility: 'HOMEROOM',
      });
    }

    for (const row of teachingAssignments) {
      const section = row.section;
      const year = row.academicYear;
      if (!section?.id || !year?.id) continue;
      const key = `${section.id}:${year.id}`;
      if (bySectionYear.has(key)) continue;
      bySectionYear.set(key, {
        section,
        academicYear: year,
        sectionId: section.id,
        academicYearId: year.id,
        academicTermId: row.academicTerm?.id ?? null,
        responsibility: 'SUBJECT_TEACHER',
      });
    }

    return [...bySectionYear.values()];
  }

  private async findManageableSections(
    schoolId: string,
    academicYearId?: string,
  ) {
    const years = academicYearId
      ? await this.academicYearsRepo.find({
          where: { id: academicYearId, schoolId },
        })
      : await this.academicYearsRepo.find({
          where: { schoolId },
          order: { isCurrent: 'DESC', startDate: 'DESC' },
          take: 1,
        });

    if (!years.length) return [];

    const sections = await this.sectionsRepo.find({
      where: { schoolId },
      relations: { classLevel: true, stream: true },
      order: { name: 'ASC' },
    });

    return sections.flatMap((section) =>
      years.map((year) => ({
        section,
        academicYear: year,
        sectionId: section.id,
        academicYearId: year.id,
        academicTermId: null,
        responsibility: 'ADMIN',
      })),
    );
  }

  async getSheet(user: CurrentUser, query: StudentAttendanceQueryDto) {
    const access = await this.assertCanAccessSection(user, query, false);
    const roster = await this.enrollmentsRepo.find({
      where: {
        schoolId: user.schoolId,
        sectionId: query.sectionId,
        academicYearId: query.academicYearId,
      },
      relations: { student: true },
      order: { student: { firstName: 'ASC', lastName: 'ASC' } },
    });
    const session = await this.findSession(user.schoolId, query);
    const records = session
      ? await this.recordsRepo.find({
          where: { sessionId: session.id },
          relations: { student: true, markedBy: true },
          order: { student: { firstName: 'ASC', lastName: 'ASC' } },
        })
      : [];

    const isLocked =
      String(session?.status ?? '') === AttendanceSessionStatus.LOCKED;

    return {
      session: session ? this.toSessionView(session) : null,
      roster,
      records: records.map((record) => this.toRecordView(record)),
      canEdit: access.canEdit && !isLocked,
      lockReason: isLocked ? 'Attendance sheet is locked by admin' : null,
      lockedBy: isLocked
        ? this.toUserSummary(session?.updatedBy ?? session?.takenBy)
        : null,
      meta: this.buildRosterMeta(roster.length),
    };
  }

  async markAllPresent(user: CurrentUser, dto: MarkAllPresentDto) {
    const roster = await this.getRosterOrThrow(
      user.schoolId,
      dto.sectionId,
      dto.academicYearId,
    );

    return this.save(user, {
      sectionId: dto.sectionId,
      academicYearId: dto.academicYearId,
      academicTermId: dto.academicTermId,
      attendanceDate: dto.attendanceDate,
      records: roster.map((row) => ({
        studentId: row.studentId,
        attendanceStatus: StudentAttendanceStatus.PRESENT,
      })),
    });
  }

  async countRoster(
    schoolId: string,
    sectionId: string,
    academicYearId: string,
  ) {
    return this.enrollmentsRepo.count({
      where: { schoolId, sectionId, academicYearId },
    });
  }

  async save(user: CurrentUser, dto: SaveStudentAttendanceDto) {
    await this.assertCanAccessSection(user, dto, true);
    await this.assertSectionYearTerm(user.schoolId, dto);
    const roster = await this.getRosterOrThrow(
      user.schoolId,
      dto.sectionId,
      dto.academicYearId,
    );
    const enrolledStudentIds = new Set(roster.map((row) => row.studentId));
    const uniqueRecordStudentIds = new Set(
      dto.records.map((row) => row.studentId),
    );

    if (uniqueRecordStudentIds.size !== dto.records.length) {
      throw new BadRequestException(
        'Duplicate student attendance records found',
      );
    }

    for (const record of dto.records) {
      if (!enrolledStudentIds.has(record.studentId)) {
        throw new BadRequestException(
          'One or more students are not enrolled in this section and year',
        );
      }
    }

    return this.dataSource.transaction(async (manager) => {
      let session = await manager.findOne(StudentAttendanceSession, {
        where: this.sessionWhere(user.schoolId, dto),
      });
      if (
        String(session?.status ?? '') === AttendanceSessionStatus.LOCKED &&
        !user.permissions?.includes('manage_attendance')
      ) {
        throw new ForbiddenException('Attendance sheet is locked');
      }

      if (!session) {
        session = manager.create(StudentAttendanceSession, {
          schoolId: user.schoolId,
          sectionId: dto.sectionId,
          academicYearId: dto.academicYearId,
          academicTermId: dto.academicTermId ?? null,
          attendanceDate: dto.attendanceDate,
          takenById: user.userId,
          submittedAt: new Date(),
          status: AttendanceSessionStatus.DRAFT as unknown as RecordStatus,
          createdById: user.userId,
        });
      }

      session.takenById = user.userId;
      session.submittedAt = new Date();
      session.updatedById = user.userId;
      session.status =
        AttendanceSessionStatus.SUBMITTED as unknown as RecordStatus;
      session = await manager.save(session);

      const existing = await manager.find(StudentAttendanceRecord, {
        where: { sessionId: session.id },
      });
      const existingByStudent = new Map(
        existing.map((record) => [record.studentId, record]),
      );
      const savedRecords: StudentAttendanceRecord[] = [];
      const now = new Date();

      for (const input of dto.records) {
        const existingRow = existingByStudent.get(input.studentId);
        const previousStatus = existingRow?.attendanceStatus ?? null;
        const previousNote = existingRow?.note ?? null;
        const row =
          existingRow ??
          manager.create(StudentAttendanceRecord, {
            sessionId: session.id,
            studentId: input.studentId,
            createdById: user.userId,
          });

        row.attendanceStatus = input.attendanceStatus;
        row.note = input.note ?? null;
        row.markedById = user.userId;
        row.markedAt = now;
        row.updatedById = user.userId;
        row.status = RecordStatus.ACTIVE;
        const savedRecord = await manager.save(row);
        savedRecords.push(savedRecord);

        const noteChanged =
          (previousNote ?? null) !== (savedRecord.note ?? null);
        const statusChanged = previousStatus !== savedRecord.attendanceStatus;
        if (!existingRow || noteChanged || statusChanged) {
          await manager.save(
            manager.create(StudentAttendanceAuditLog, {
              schoolId: user.schoolId,
              sessionId: session.id,
              attendanceRecordId: savedRecord.id,
              studentId: savedRecord.studentId,
              action: existingRow
                ? AttendanceAuditAction.UPDATED
                : AttendanceAuditAction.CREATED,
              previousStatus,
              newStatus: savedRecord.attendanceStatus,
              previousNote,
              newNote: savedRecord.note ?? null,
              changedById: user.userId,
              changedAt: now,
              status: RecordStatus.ACTIVE,
              createdById: user.userId,
            }),
          );
        }
      }

      await this.syncAbsentAlerts(manager, savedRecords);
      return {
        session: this.toSessionView(session),
        records: savedRecords,
        alertCount: await manager.count(StudentAttendanceAlert, {
          where: { attendanceRecordId: InIds(savedRecords.map((r) => r.id)) },
        }),
      };
    });
  }

  async lock(user: CurrentUser, dto: LockStudentAttendanceDto) {
    if (!user.permissions?.includes('manage_attendance')) {
      throw new ForbiddenException('Missing permission: manage_attendance');
    }
    await this.assertSectionYearTerm(user.schoolId, dto);
    const session = await this.sessionsRepo.findOne({
      where: this.sessionWhere(user.schoolId, dto),
    });
    if (!session) throw new NotFoundException('Attendance sheet not found');

    session.status = AttendanceSessionStatus.LOCKED as unknown as RecordStatus;
    session.updatedById = user.userId;
    return this.toSessionView(await this.sessionsRepo.save(session));
  }

  async sectionReport(
    user: CurrentUser,
    query: SectionAttendanceReportQueryDto,
  ) {
    this.assertDateRange(query.dateFrom, query.dateTo);
    await this.assertCanAccessSection(
      user,
      {
        sectionId: query.sectionId,
        academicYearId: query.academicYearId,
        academicTermId: query.academicTermId,
      },
      false,
    );

    const sessions = await this.sessionsRepo.find({
      where: {
        schoolId: user.schoolId,
        sectionId: query.sectionId,
        academicYearId: query.academicYearId,
        ...(query.academicTermId
          ? { academicTermId: query.academicTermId }
          : {}),
        attendanceDate: Between(query.dateFrom, query.dateTo),
      },
      relations: {
        records: { student: true, markedBy: true },
        takenBy: true,
        updatedBy: true,
      },
      order: { attendanceDate: 'ASC' },
    });

    const days = sessions.map((session) => {
      const totals = this.emptyAttendanceTotals();
      for (const record of session.records ?? []) {
        totals[record.attendanceStatus] += 1;
      }
      return {
        session: this.toSessionView(session),
        totals,
        records: (session.records ?? []).map((record) =>
          this.toRecordView(record),
        ),
      };
    });

    return {
      sectionId: query.sectionId,
      academicYearId: query.academicYearId,
      academicTermId: query.academicTermId ?? null,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      totals: days.reduce((acc, day) => {
        for (const status of Object.values(StudentAttendanceStatus)) {
          acc[status] += day.totals[status];
        }
        return acc;
      }, this.emptyAttendanceTotals()),
      days,
    };
  }

  async studentReport(
    user: CurrentUser,
    query: StudentAttendanceReportQueryDto,
  ) {
    this.assertDateRange(query.dateFrom, query.dateTo);
    const enrollment = await this.enrollmentsRepo.findOne({
      where: {
        schoolId: user.schoolId,
        studentId: query.studentId,
        academicYearId: query.academicYearId,
      },
      relations: { section: { classLevel: true, stream: true }, student: true },
    });
    if (!enrollment) {
      throw new NotFoundException('Student enrollment not found for this year');
    }

    await this.assertCanAccessSection(
      user,
      {
        sectionId: enrollment.sectionId,
        academicYearId: query.academicYearId,
      },
      false,
    );

    const records = await this.recordsRepo.find({
      where: {
        studentId: query.studentId,
        session: {
          schoolId: user.schoolId,
          academicYearId: query.academicYearId,
          attendanceDate: Between(query.dateFrom, query.dateTo),
        },
      },
      relations: {
        session: { takenBy: true, updatedBy: true },
        markedBy: true,
      },
      order: { session: { attendanceDate: 'ASC' } },
    });

    const totals = this.emptyAttendanceTotals();
    for (const record of records) {
      totals[record.attendanceStatus] += 1;
    }

    return {
      student: enrollment.student,
      section: enrollment.section,
      academicYearId: query.academicYearId,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      totals,
      records: records.map((record) => ({
        ...this.toRecordView(record),
        session: this.toSessionView(record.session),
      })),
    };
  }

  async auditLogs(user: CurrentUser, query: AttendanceAuditQueryDto) {
    let session: StudentAttendanceSession | null = null;

    if (query.sessionId) {
      session = await this.sessionsRepo.findOne({
        where: { id: query.sessionId, schoolId: user.schoolId },
      });
    } else if (
      query.sectionId &&
      query.academicYearId &&
      query.attendanceDate
    ) {
      session = await this.sessionsRepo.findOne({
        where: this.sessionWhere(user.schoolId, {
          sectionId: query.sectionId,
          academicYearId: query.academicYearId,
          academicTermId: query.academicTermId,
          attendanceDate: query.attendanceDate,
        }),
      });
    } else {
      throw new BadRequestException(
        'Provide sessionId or sectionId, academicYearId, and attendanceDate',
      );
    }

    if (!session) throw new NotFoundException('Attendance sheet not found');
    await this.assertCanAccessSection(
      user,
      {
        sectionId: session.sectionId,
        academicYearId: session.academicYearId,
        academicTermId: session.academicTermId,
      },
      false,
    );

    const logs = await this.auditLogsRepo.find({
      where: { sessionId: session.id, schoolId: user.schoolId },
      relations: { student: true, changedBy: true },
      order: { changedAt: 'DESC' },
    });

    return logs.map((log) => ({
      id: log.id,
      action: log.action,
      student: log.student,
      previousStatus: log.previousStatus ?? null,
      newStatus: log.newStatus,
      previousNote: log.previousNote ?? null,
      newNote: log.newNote ?? null,
      changedAt: log.changedAt,
      changedBy: this.toUserSummary(log.changedBy),
    }));
  }

  private async assertSectionYearTerm(
    schoolId: string,
    input: {
      sectionId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    const [section, year] = await Promise.all([
      this.sectionsRepo.findOne({ where: { id: input.sectionId, schoolId } }),
      this.academicYearsRepo.findOne({
        where: { id: input.academicYearId, schoolId },
      }),
    ]);
    if (!section)
      throw new BadRequestException('Section not found in this school');
    if (!year)
      throw new BadRequestException('Academic year not found in this school');

    if (input.academicTermId) {
      const term = await this.academicTermsRepo.findOne({
        where: {
          id: input.academicTermId,
          schoolId,
          academicYearId: input.academicYearId,
        },
      });
      if (!term) {
        throw new BadRequestException(
          'Academic term not found in this academic year',
        );
      }
    }
  }

  private async assertCanAccessSection(
    user: CurrentUser,
    input: {
      sectionId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
    write: boolean,
  ): Promise<{ canEdit: boolean; isAdmin: boolean; isHomeroom: boolean }> {
    const permissions = new Set(user.permissions ?? []);
    if (permissions.has('manage_attendance')) {
      return { canEdit: true, isAdmin: true, isHomeroom: false };
    }
    if (!permissions.has('take_attendance') && write) {
      throw new ForbiddenException('Missing permission: take_attendance');
    }
    if (
      !write &&
      !permissions.has('take_attendance') &&
      !permissions.has('view_attendance')
    ) {
      throw new ForbiddenException(
        'Missing one of permissions: take_attendance, view_attendance',
      );
    }

    const [homeroom, teacherAssignment] = await Promise.all([
      this.homeroomAssignmentsRepo.findOne({
        where: input.academicTermId
          ? [
              {
                schoolId: user.schoolId,
                teacherId: user.userId,
                sectionId: input.sectionId,
                academicYearId: input.academicYearId,
                academicTermId: input.academicTermId,
              },
              {
                schoolId: user.schoolId,
                teacherId: user.userId,
                sectionId: input.sectionId,
                academicYearId: input.academicYearId,
                academicTermId: IsNull(),
              },
            ]
          : {
              schoolId: user.schoolId,
              teacherId: user.userId,
              sectionId: input.sectionId,
              academicYearId: input.academicYearId,
              academicTermId: IsNull(),
            },
      }),
      this.teacherAssignmentsRepo.findOne({
        where: {
          teacher: { id: user.userId, schoolId: user.schoolId },
          section: { id: input.sectionId, schoolId: user.schoolId },
          academicYear: { id: input.academicYearId, schoolId: user.schoolId },
        },
      }),
    ]);

    if (!homeroom && !teacherAssignment) {
      throw new ForbiddenException(
        'You can only access attendance for your assigned sections',
      );
    }

    if (write && !homeroom) {
      throw new ForbiddenException(
        'Only homeroom teachers can submit official daily attendance',
      );
    }

    return {
      canEdit: Boolean(homeroom && permissions.has('take_attendance')),
      isAdmin: false,
      isHomeroom: Boolean(homeroom),
    };
  }

  private async getRosterOrThrow(
    schoolId: string,
    sectionId: string,
    academicYearId: string,
  ) {
    const roster = await this.enrollmentsRepo.find({
      where: { schoolId, sectionId, academicYearId },
      relations: { student: true },
      order: { student: { firstName: 'ASC', lastName: 'ASC' } },
    });
    if (!roster.length) {
      throw new NotFoundException(
        'No enrolled students found for this section',
      );
    }
    return roster;
  }

  private async findSession(
    schoolId: string,
    query: StudentAttendanceQueryDto,
  ) {
    return this.sessionsRepo.findOne({
      where: this.sessionWhere(schoolId, query),
      relations: {
        section: true,
        academicYear: true,
        academicTerm: true,
        takenBy: true,
        createdBy: true,
        updatedBy: true,
      },
    });
  }

  private buildRosterMeta(rosterCount: number) {
    if (rosterCount > 0) {
      return { rosterEmpty: false, hint: null };
    }
    return {
      rosterEmpty: true,
      hint: 'No students enrolled for this section and year. Check enrollments.',
    };
  }

  private toSessionView(session: StudentAttendanceSession) {
    return {
      id: session.id,
      status: session.status,
      attendanceDate: session.attendanceDate,
      sectionId: session.sectionId,
      academicYearId: session.academicYearId,
      academicTermId: session.academicTermId ?? null,
      submittedAt: session.submittedAt ?? null,
      submittedBy: this.toUserSummary(session.takenBy),
      createdBy: this.toUserSummary(session.createdBy),
      lastUpdatedBy: this.toUserSummary(session.updatedBy ?? session.takenBy),
      updatedAt: session.updatedAt,
    };
  }

  private toRecordView(record: StudentAttendanceRecord) {
    return {
      id: record.id,
      studentId: record.studentId,
      attendanceStatus: record.attendanceStatus,
      note: record.note ?? null,
      student: record.student,
      markedAt: record.markedAt,
      markedBy: this.toUserSummary(record.markedBy),
    };
  }

  private toUserSummary(
    user?: {
      id?: string;
      firstName?: string;
      lastName?: string;
      email?: string | null;
    } | null,
  ) {
    if (!user?.id) return null;
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    };
  }

  private emptyAttendanceTotals() {
    return {
      [StudentAttendanceStatus.PRESENT]: 0,
      [StudentAttendanceStatus.ABSENT]: 0,
      [StudentAttendanceStatus.LATE]: 0,
      [StudentAttendanceStatus.EXCUSED]: 0,
    };
  }

  private assertDateRange(dateFrom: string, dateTo: string) {
    if (dateFrom > dateTo) {
      throw new BadRequestException(
        'dateFrom must be before or equal to dateTo',
      );
    }
  }

  private sessionWhere(
    schoolId: string,
    input: {
      sectionId: string;
      academicYearId: string;
      academicTermId?: string | null;
      attendanceDate: string;
    },
  ) {
    return {
      schoolId,
      sectionId: input.sectionId,
      academicYearId: input.academicYearId,
      academicTermId: input.academicTermId ?? IsNull(),
      attendanceDate: input.attendanceDate,
    };
  }

  private async syncAbsentAlerts(
    manager: EntityManager,
    records: StudentAttendanceRecord[],
  ) {
    const absentRecords = records.filter(
      (record) => record.attendanceStatus === StudentAttendanceStatus.ABSENT,
    );
    const presentRecordIds = records
      .filter(
        (record) => record.attendanceStatus !== StudentAttendanceStatus.ABSENT,
      )
      .map((record) => record.id);

    if (presentRecordIds.length) {
      await manager.delete(StudentAttendanceAlert, {
        attendanceRecordId: InIds(presentRecordIds),
        alertStatus: AttendanceAlertStatus.PENDING,
      });
    }

    if (!absentRecords.length) return;

    const parentProfiles = await manager.getRepository(ParentProfile).find({
      where: {
        students: { id: In(absentRecords.map((record) => record.studentId)) },
      },
      relations: { students: true },
    });

    const parentsByStudent = new Map<string, ParentProfile[]>();
    for (const parent of parentProfiles) {
      for (const student of parent.students ?? []) {
        const list = parentsByStudent.get(student.id) ?? [];
        list.push(parent);
        parentsByStudent.set(student.id, list);
      }
    }

    for (const record of absentRecords) {
      for (const parent of parentsByStudent.get(record.studentId) ?? []) {
        const exists = await manager.findOne(StudentAttendanceAlert, {
          where: {
            attendanceRecordId: record.id,
            parentProfileId: parent.id,
          },
        });
        if (exists) continue;

        await manager.save(
          manager.create(StudentAttendanceAlert, {
            attendanceRecordId: record.id,
            studentId: record.studentId,
            parentProfileId: parent.id,
            alertStatus: AttendanceAlertStatus.PENDING,
            status: RecordStatus.ACTIVE,
          }),
        );
      }
    }
  }
}

function InIds(ids: string[]) {
  return In(ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
}
