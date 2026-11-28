import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { ExamPeriodSection } from '../entities/exam-period-section.entity';
import { ExamPeriod } from '../entities/exam-period.entity';
import { ExamScoreAuditLog } from '../entities/exam-score-audit-log.entity';
import { ExamScore } from '../entities/exam-score.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { Section } from '../entities/section.entity';
import { Subject } from '../entities/subject.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { CreateExamPeriodDto } from './dto/create-exam-period.dto';
import {
  ExamAssignmentsQueryDto,
  ExamMissingScoresQueryDto,
  ExamPeriodsQueryDto,
  ExamScoreGridQueryDto,
} from './dto/exam-query.dto';
import { SaveExamScoresDto } from './dto/save-exam-scores.dto';
import { UpdateExamPeriodStatusDto } from './dto/update-exam-period-status.dto';
import { ExamPeriodStatus } from './enums/exam-period-status.enum';
import { PermissionKeys } from '../../roles/permission-keys';
import { ExamScoreAuditAction } from './enums/exam-score-audit-action.enum';

@Injectable()
export class ExamsService {
  constructor(
    @InjectRepository(ExamPeriod)
    private readonly examPeriodsRepo: Repository<ExamPeriod>,
    @InjectRepository(ExamPeriodSection)
    private readonly examPeriodSectionsRepo: Repository<ExamPeriodSection>,
    @InjectRepository(ExamScore)
    private readonly examScoresRepo: Repository<ExamScore>,
    @InjectRepository(ExamScoreAuditLog)
    private readonly examScoreAuditRepo: Repository<ExamScoreAuditLog>,
    @InjectRepository(TeacherAssignment)
    private readonly assignmentsRepo: Repository<TeacherAssignment>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(Section)
    private readonly sectionsRepo: Repository<Section>,
    @InjectRepository(Subject)
    private readonly subjectsRepo: Repository<Subject>,
    @InjectRepository(AcademicYear)
    private readonly yearsRepo: Repository<AcademicYear>,
    @InjectRepository(AcademicTerm)
    private readonly termsRepo: Repository<AcademicTerm>,
    private readonly dataSource: DataSource,
  ) {}

  async createPeriod(user: CurrentUser, dto: CreateExamPeriodDto) {
    this.assertCanManageExams(user);
    await this.assertScopedPeriodIds(user.schoolId, dto);

    const periodId = await this.dataSource.transaction(async (manager) => {
      const period = manager.create(ExamPeriod, {
        schoolId: user.schoolId,
        academicYearId: dto.academicYearId,
        academicTermId: dto.academicTermId ?? null,
        name: dto.name,
        startDate: dto.startDate,
        endDate: dto.endDate,
        maxScore: dto.maxScore.toFixed(2),
        examStatus: dto.examStatus ?? ExamPeriodStatus.OPEN,
        createdByUserId: user.userId,
        status: RecordStatus.ACTIVE,
        createdById: user.userId,
      });
      const savedPeriod = await manager.save(period);

      await manager.save(
        dto.sectionIds.map((sectionId) =>
          manager.create(ExamPeriodSection, {
            examPeriodId: savedPeriod.id,
            sectionId,
            status: RecordStatus.ACTIVE,
            createdById: user.userId,
          }),
        ),
      );

      return savedPeriod.id;
    });

    return this.getPeriodOrThrow(user.schoolId, periodId);
  }

  async findPeriods(user: CurrentUser, query: ExamPeriodsQueryDto) {
    await this.assertCanAccessExams(user);
    return this.examPeriodsRepo.find({
      where: {
        schoolId: user.schoolId,
        ...(query.academicYearId
          ? { academicYearId: query.academicYearId }
          : {}),
      },
      relations: {
        academicYear: true,
        academicTerm: true,
        sections: { section: { classLevel: true, stream: true } },
      },
      order: { startDate: 'DESC', createdAt: 'DESC' },
    });
  }

  async updatePeriodStatus(
    user: CurrentUser,
    id: string,
    dto: UpdateExamPeriodStatusDto,
  ) {
    this.assertCanManageExams(user);
    const period = await this.getPeriodOrThrow(user.schoolId, id);
    period.examStatus = dto.examStatus;
    period.updatedById = user.userId;
    return this.examPeriodsRepo.save(period);
  }

  async findMyAssignments(user: CurrentUser, query: ExamAssignmentsQueryDto) {
    await this.assertCanAccessExams(user);
    const period = query.examPeriodId
      ? await this.getPeriodOrThrow(user.schoolId, query.examPeriodId)
      : null;
    const includedSectionIds = period
      ? (period.sections ?? []).map((row) => row.sectionId)
      : undefined;

    if (period && !includedSectionIds?.length) return [];

    const canManage = user.permissions?.includes(PermissionKeys.MANAGE_EXAMS);
    const assignments = await this.assignmentsRepo.find({
      where: {
        ...(canManage
          ? {}
          : { teacher: { id: user.userId, schoolId: user.schoolId } }),
        ...(includedSectionIds
          ? { section: { id: In(includedSectionIds), schoolId: user.schoolId } }
          : { section: { schoolId: user.schoolId } }),
        ...(query.academicYearId || period?.academicYearId
          ? {
              academicYear: {
                id: query.academicYearId ?? period?.academicYearId,
                schoolId: user.schoolId,
              },
            }
          : { academicYear: { schoolId: user.schoolId } }),
      },
      relations: {
        teacher: true,
        subject: true,
        section: { classLevel: true, stream: true },
        academicYear: true,
        academicTerm: true,
      },
      order: { createdAt: 'DESC' },
    });

    return assignments.map((assignment) => this.toAssignmentView(assignment));
  }

  async getScoreGrid(
    user: CurrentUser,
    examPeriodId: string,
    query: ExamScoreGridQueryDto,
  ) {
    const period = await this.getPeriodOrThrow(user.schoolId, examPeriodId);
    await this.assertCanViewExamScores(user, period, query);
    await this.assertSectionIncluded(period, query.sectionId);

    const [roster, scores] = await Promise.all([
      this.enrollmentsRepo.find({
        where: {
          schoolId: user.schoolId,
          sectionId: query.sectionId,
          academicYearId: query.academicYearId,
        },
        relations: { student: true },
        order: { student: { firstName: 'ASC', lastName: 'ASC' } },
      }),
      this.examScoresRepo.find({
        where: {
          examPeriodId: period.id,
          sectionId: query.sectionId,
          subjectId: query.subjectId,
        },
        relations: { student: true, gradedBy: true },
      }),
    ]);

    return {
      examPeriod: period,
      roster,
      scores: scores.map((score) => this.toScoreView(score)),
      canEdit: await this.canEditExamScores(user, period, query),
      meta: this.buildRosterMeta(roster.length),
    };
  }

  async getMissingScores(
    user: CurrentUser,
    examPeriodId: string,
    query: ExamMissingScoresQueryDto,
  ) {
    const period = await this.getPeriodOrThrow(user.schoolId, examPeriodId);
    await this.assertCanAccessExams(user);

    const sectionIds = (period.sections ?? [])
      .map((row) => row.sectionId)
      .filter((id) => !query.sectionId || id === query.sectionId);

    if (!sectionIds.length) {
      return this.emptyMissingScoresResponse(period);
    }

    if (query.sectionId) {
      await this.assertSectionIncluded(period, query.sectionId);
    }

    const canManage = user.permissions?.includes(PermissionKeys.MANAGE_EXAMS);
    const assignments = await this.assignmentsRepo.find({
      where: sectionIds.map((sectionId) => ({
        section: { id: sectionId, schoolId: user.schoolId },
        academicYear: { id: period.academicYearId, schoolId: user.schoolId },
        ...(canManage
          ? {}
          : { teacher: { id: user.userId, schoolId: user.schoolId } }),
        ...(query.subjectId
          ? { subject: { id: query.subjectId, schoolId: user.schoolId } }
          : {}),
      })),
      relations: {
        subject: true,
        section: { classLevel: true, stream: true },
      },
    });

    const gridKeys = new Map<
      string,
      { sectionId: string; subjectId: string; section: Section; subject: Subject }
    >();
    for (const assignment of assignments) {
      const sectionId = assignment.section?.id;
      const subjectId = assignment.subject?.id;
      if (!sectionId || !subjectId || !assignment.section || !assignment.subject) {
        continue;
      }
      gridKeys.set(`${sectionId}:${subjectId}`, {
        sectionId,
        subjectId,
        section: assignment.section,
        subject: assignment.subject,
      });
    }

    const grids = await Promise.all(
      [...gridKeys.values()].map((grid) =>
        this.buildMissingScoreGrid(period, grid),
      ),
    );

    const totalExpected = grids.reduce((sum, grid) => sum + grid.rosterCount, 0);
    const totalMissing = grids.reduce((sum, grid) => sum + grid.missingCount, 0);
    const incompleteGrids = grids.filter((grid) => grid.missingCount > 0).length;

    return {
      examPeriod: {
        id: period.id,
        name: period.name,
        academicYearId: period.academicYearId,
        academicTermId: period.academicTermId ?? null,
        examStatus: period.examStatus,
      },
      summary: {
        totalExpected,
        totalMissing,
        completeGrids: grids.length - incompleteGrids,
        incompleteGrids,
      },
      grids,
    };
  }

  async saveScores(
    user: CurrentUser,
    examPeriodId: string,
    dto: SaveExamScoresDto,
  ) {
    const period = await this.getPeriodOrThrow(user.schoolId, examPeriodId);
    await this.assertCanEditExamScores(user, period, dto);
    await this.assertSectionIncluded(period, dto.sectionId);

    if (
      period.examStatus === ExamPeriodStatus.LOCKED ||
      period.examStatus === ExamPeriodStatus.PUBLISHED
    ) {
      throw new BadRequestException('This exam period is locked');
    }

    const maxScore = Number(period.maxScore);
    const roster = await this.enrollmentsRepo.find({
      where: {
        schoolId: user.schoolId,
        sectionId: dto.sectionId,
        academicYearId: dto.academicYearId,
      },
    });
    const enrolledIds = new Set(roster.map((row) => row.studentId));
    const uniqueIds = new Set(dto.scores.map((score) => score.studentId));
    if (uniqueIds.size !== dto.scores.length) {
      throw new BadRequestException('Duplicate student score rows found');
    }

    for (const score of dto.scores) {
      if (!enrolledIds.has(score.studentId)) {
        throw new BadRequestException('One or more students are not enrolled');
      }
      if (score.score !== undefined && score.score > maxScore) {
        throw new BadRequestException('Score cannot exceed exam max score');
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.find(ExamScore, {
        where: {
          examPeriodId: period.id,
          sectionId: dto.sectionId,
          subjectId: dto.subjectId,
        },
      });
      const existingByStudent = new Map(
        existing.map((score) => [score.studentId, score]),
      );
      const now = new Date();
      const saved: ExamScore[] = [];

      for (const input of dto.scores) {
        const existingScore = existingByStudent.get(input.studentId);
        const previousScore = existingScore?.score ?? null;
        const previousNote = existingScore?.note ?? null;
        const row =
          existingScore ??
          manager.create(ExamScore, {
            examPeriodId: period.id,
            sectionId: dto.sectionId,
            subjectId: dto.subjectId,
            academicYearId: dto.academicYearId,
            academicTermId: dto.academicTermId ?? null,
            studentId: input.studentId,
            createdById: user.userId,
          });

        row.score =
          input.score === undefined || input.score === null
            ? null
            : input.score.toFixed(2);
        row.note = input.note ?? null;
        row.gradedById = user.userId;
        row.gradedAt = now;
        row.updatedById = user.userId;
        row.status = RecordStatus.ACTIVE;

        const savedScore = await manager.save(row);
        saved.push(savedScore);

        if (
          !existingScore ||
          previousScore !== savedScore.score ||
          (previousNote ?? null) !== (savedScore.note ?? null)
        ) {
          await manager.save(
            manager.create(ExamScoreAuditLog, {
              examPeriodId: period.id,
              examScoreId: savedScore.id,
              studentId: savedScore.studentId,
              action: existingScore
                ? ExamScoreAuditAction.UPDATED
                : ExamScoreAuditAction.CREATED,
              previousScore,
              newScore: savedScore.score ?? null,
              previousNote,
              newNote: savedScore.note ?? null,
              changedById: user.userId,
              changedAt: now,
              status: RecordStatus.ACTIVE,
              createdById: user.userId,
            }),
          );
        }
      }

      return {
        count: saved.length,
        scores: saved.map((score) => this.toScoreView(score)),
      };
    });
  }

  private assertCanManageExams(user: CurrentUser) {
    if (!user.permissions?.includes(PermissionKeys.MANAGE_EXAMS)) {
      throw new ForbiddenException('Missing permission: manage_exams');
    }
  }

  private async assertCanAccessExams(user: CurrentUser) {
    if (
      user.permissions?.includes(PermissionKeys.MANAGE_EXAMS) ||
      user.permissions?.includes('enter_exam_scores') ||
      user.permissions?.includes('view_exam_scores')
    ) {
      return;
    }
    const assignment = await this.assignmentsRepo.findOne({
      where: {
        teacher: { id: user.userId, schoolId: user.schoolId },
        academicYear: { schoolId: user.schoolId },
      },
    });
    if (!assignment) {
      throw new ForbiddenException(
        'Missing one of permissions: manage_exams, enter_exam_scores, view_exam_scores',
      );
    }
  }

  private async assertCanViewExamScores(
    user: CurrentUser,
    period: ExamPeriod,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    if (user.permissions?.includes(PermissionKeys.MANAGE_EXAMS)) return;
    const isAssigned = await this.isAssignedTeacher(user, input);
    if (isAssigned) return;
    if (
      !user.permissions?.includes('enter_exam_scores') &&
      !user.permissions?.includes('view_exam_scores')
    ) {
      throw new ForbiddenException(
        'Missing one of permissions: enter_exam_scores, view_exam_scores',
      );
    }
    throw new ForbiddenException(
      `You can only access ${period.name} scores for your assigned subject sections`,
    );
  }

  private async assertCanEditExamScores(
    user: CurrentUser,
    period: ExamPeriod,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    if (user.permissions?.includes(PermissionKeys.MANAGE_EXAMS)) return;
    const isAssigned = await this.isAssignedTeacher(user, input);
    if (isAssigned) return;
    if (!user.permissions?.includes('enter_exam_scores')) {
      throw new ForbiddenException('Missing permission: enter_exam_scores');
    }
    throw new ForbiddenException(
      `You can only enter ${period.name} scores for your assigned subject sections`,
    );
  }

  private async canEditExamScores(
    user: CurrentUser,
    period: ExamPeriod,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    try {
      await this.assertCanEditExamScores(user, period, input);
      return (
        period.examStatus !== ExamPeriodStatus.LOCKED &&
        period.examStatus !== ExamPeriodStatus.PUBLISHED
      );
    } catch {
      return false;
    }
  }

  private async isAssignedTeacher(
    user: CurrentUser,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    const where = input.academicTermId
      ? [
          {
            teacher: { id: user.userId, schoolId: user.schoolId },
            section: { id: input.sectionId, schoolId: user.schoolId },
            subject: { id: input.subjectId, schoolId: user.schoolId },
            academicYear: { id: input.academicYearId, schoolId: user.schoolId },
            academicTerm: { id: input.academicTermId },
          },
          {
            teacher: { id: user.userId, schoolId: user.schoolId },
            section: { id: input.sectionId, schoolId: user.schoolId },
            subject: { id: input.subjectId, schoolId: user.schoolId },
            academicYear: { id: input.academicYearId, schoolId: user.schoolId },
            academicTerm: IsNull(),
          },
        ]
      : {
          teacher: { id: user.userId, schoolId: user.schoolId },
          section: { id: input.sectionId, schoolId: user.schoolId },
          subject: { id: input.subjectId, schoolId: user.schoolId },
          academicYear: { id: input.academicYearId, schoolId: user.schoolId },
        };

    return Boolean(await this.assignmentsRepo.findOne({ where }));
  }

  private async assertScopedPeriodIds(
    schoolId: string,
    input: {
      academicYearId: string;
      academicTermId?: string | null;
      sectionIds: string[];
    },
  ) {
    const [year, sections] = await Promise.all([
      this.yearsRepo.findOne({ where: { id: input.academicYearId, schoolId } }),
      this.sectionsRepo.find({
        where: { id: In([...new Set(input.sectionIds)]), schoolId },
      }),
    ]);
    if (!year) throw new BadRequestException('Academic year not found');
    if (sections.length !== new Set(input.sectionIds).size) {
      throw new BadRequestException('One or more sections not found');
    }

    if (input.academicTermId) {
      const term = await this.termsRepo.findOne({
        where: {
          id: input.academicTermId,
          schoolId,
          academicYearId: input.academicYearId,
        },
      });
      if (!term) throw new BadRequestException('Academic term not found');
    }
  }

  private async assertSectionIncluded(period: ExamPeriod, sectionId: string) {
    if ((period.sections ?? []).some((row) => row.sectionId === sectionId)) {
      return;
    }
    throw new BadRequestException(
      'Section is not included in this exam period',
    );
  }

  private async getPeriodOrThrow(schoolId: string, id: string) {
    const period = await this.examPeriodsRepo.findOne({
      where: { id, schoolId },
      relations: {
        academicYear: true,
        academicTerm: true,
        sections: { section: { classLevel: true, stream: true } },
      },
    });
    if (!period) throw new NotFoundException('Exam period not found');
    return period;
  }

  private toAssignmentView(assignment: TeacherAssignment) {
    return {
      ...assignment,
      teacherId: assignment.teacher?.id,
      subjectId: assignment.subject?.id,
      sectionId: assignment.section?.id,
      academicYearId: assignment.academicYear?.id,
      academicTermId: assignment.academicTerm?.id ?? null,
    };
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

  private emptyMissingScoresResponse(period: ExamPeriod) {
    return {
      examPeriod: {
        id: period.id,
        name: period.name,
        academicYearId: period.academicYearId,
        academicTermId: period.academicTermId ?? null,
        examStatus: period.examStatus,
      },
      summary: {
        totalExpected: 0,
        totalMissing: 0,
        completeGrids: 0,
        incompleteGrids: 0,
      },
      grids: [],
    };
  }

  private async buildMissingScoreGrid(
    period: ExamPeriod,
    grid: {
      sectionId: string;
      subjectId: string;
      section: Section;
      subject: Subject;
    },
  ) {
    const [roster, scores] = await Promise.all([
      this.enrollmentsRepo.find({
        where: {
          schoolId: period.schoolId,
          sectionId: grid.sectionId,
          academicYearId: period.academicYearId,
        },
        relations: { student: true },
        order: { student: { firstName: 'ASC', lastName: 'ASC' } },
      }),
      this.examScoresRepo.find({
        where: {
          examPeriodId: period.id,
          sectionId: grid.sectionId,
          subjectId: grid.subjectId,
        },
      }),
    ]);

    const scoredStudentIds = new Set(
      scores
        .filter((row) => row.score !== null && row.score !== undefined)
        .map((row) => row.studentId),
    );
    const missingStudents = roster
      .filter((row) => !scoredStudentIds.has(row.studentId))
      .map((row) => ({
        studentId: row.studentId,
        firstName: row.student?.firstName ?? null,
        lastName: row.student?.lastName ?? null,
      }));

    return {
      sectionId: grid.sectionId,
      subjectId: grid.subjectId,
      section: grid.section,
      subject: grid.subject,
      rosterCount: roster.length,
      scoredCount: scoredStudentIds.size,
      missingCount: missingStudents.length,
      missingStudents,
      meta: this.buildRosterMeta(roster.length),
    };
  }

  private toScoreView(score: ExamScore) {
    return {
      id: score.id,
      examPeriodId: score.examPeriodId,
      sectionId: score.sectionId,
      subjectId: score.subjectId,
      academicYearId: score.academicYearId,
      academicTermId: score.academicTermId ?? null,
      studentId: score.studentId,
      score:
        score.score === null || score.score === undefined
          ? null
          : Number(score.score),
      note: score.note ?? null,
      student: score.student,
      gradedAt: score.gradedAt,
      gradedBy: score.gradedBy
        ? {
            id: score.gradedBy.id,
            firstName: score.gradedBy.firstName,
            lastName: score.gradedBy.lastName,
            email: score.gradedBy.email,
          }
        : null,
    };
  }
}
