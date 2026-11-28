import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import {
  AppBadRequestException,
  AppForbiddenException,
} from '../../../common/errors/app-exceptions';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { Student } from '../../students/entities/student.entity';
import { AssessmentScore } from '../entities/assessment-score.entity';
import { Assessment } from '../entities/assessment.entity';
import { ExamScore } from '../entities/exam-score.entity';
import { GradingScaleBand } from '../entities/grading-scale-band.entity';
import { PublishedReportCard } from '../entities/published-report-card.entity';
import { ResultFormulaComponent } from '../entities/result-formula-component.entity';
import { ResultFormula } from '../entities/result-formula.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { StudentAttendanceRecord } from '../entities/student-attendance-record.entity';
import { StudentAttendanceSession } from '../entities/student-attendance-session.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { ResultComponentType } from '../result-rules/enums/result-component-type.enum';
import { PublishReportCardDto } from './dto/publish-report-card.dto';
import { BulkPublishReportCardsDto } from './dto/bulk-publish-report-cards.dto';
import { ReportCardPreviewQueryDto } from './dto/report-card-preview-query.dto';
import { ReportCardStatus } from './enums/report-card-status.enum';

type AttendanceTotals = {
  PRESENT: number;
  ABSENT: number;
  LATE: number;
  EXCUSED: number;
};

@Injectable()
export class ReportCardsService {
  constructor(
    @InjectRepository(Student)
    private readonly studentsRepo: Repository<Student>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(TeacherAssignment)
    private readonly assignmentsRepo: Repository<TeacherAssignment>,
    @InjectRepository(ResultFormula)
    private readonly formulasRepo: Repository<ResultFormula>,
    @InjectRepository(Assessment)
    private readonly assessmentsRepo: Repository<Assessment>,
    @InjectRepository(AssessmentScore)
    private readonly assessmentScoresRepo: Repository<AssessmentScore>,
    @InjectRepository(ExamScore)
    private readonly examScoresRepo: Repository<ExamScore>,
    @InjectRepository(StudentAttendanceSession)
    private readonly attendanceSessionsRepo: Repository<StudentAttendanceSession>,
    @InjectRepository(StudentAttendanceRecord)
    private readonly attendanceRecordsRepo: Repository<StudentAttendanceRecord>,
    @InjectRepository(PublishedReportCard)
    private readonly publishedReportCardsRepo: Repository<PublishedReportCard>,
  ) {}

  async preview(user: CurrentUser, query: ReportCardPreviewQueryDto) {
    const student = await this.studentsRepo.findOne({
      where: { id: query.studentId, schoolId: user.schoolId },
    });
    if (!student) throw new NotFoundException('Student not found');

    const enrollment = await this.enrollmentsRepo.findOne({
      where: {
        schoolId: user.schoolId,
        studentId: query.studentId,
        academicYearId: query.academicYearId,
      },
      relations: {
        section: { classLevel: true, stream: true },
        academicYear: true,
      },
    });
    if (!enrollment) {
      throw new BadRequestException('Student is not enrolled for this year');
    }

    await this.assertCanPreview(user, enrollment);

    const assignments = await this.assignmentsRepo.find({
      where: query.academicTermId
        ? [
            {
              section: { id: enrollment.sectionId, schoolId: user.schoolId },
              academicYear: {
                id: query.academicYearId,
                schoolId: user.schoolId,
              },
              academicTerm: { id: query.academicTermId },
            },
            {
              section: { id: enrollment.sectionId, schoolId: user.schoolId },
              academicYear: {
                id: query.academicYearId,
                schoolId: user.schoolId,
              },
              academicTerm: IsNull(),
            },
          ]
        : {
            section: { id: enrollment.sectionId, schoolId: user.schoolId },
            academicYear: { id: query.academicYearId, schoolId: user.schoolId },
          },
      relations: { subject: true, teacher: true },
      order: { subject: { name: 'ASC' } },
    });

    const subjectsById = new Map(
      assignments.map((assignment) => [assignment.subject.id, assignment]),
    );
    const subjects = [...subjectsById.values()];
    const rows = await Promise.all(
      subjects.map((assignment) =>
        this.calculateSubjectRow(user.schoolId, query, enrollment, assignment),
      ),
    );
    const attendance = await this.calculateAttendance(query, enrollment);
    const completeRows = rows.filter((row) => row.isComplete);
    const totalScore = completeRows.reduce(
      (sum, row) => sum + (row.finalScore ?? 0),
      0,
    );

    return {
      student,
      enrollment,
      academicYear: enrollment.academicYear,
      academicTermId: query.academicTermId ?? null,
      attendance,
      subjects: rows,
      summary: {
        subjectCount: rows.length,
        completeSubjectCount: completeRows.length,
        averageScore: completeRows.length
          ? totalScore / completeRows.length
          : null,
        isComplete: completeRows.length === rows.length && rows.length > 0,
      },
    };
  }

  async publish(user: CurrentUser, dto: PublishReportCardDto) {
    this.assertCanPublish(user);
    return this.publishOne(user, dto);
  }

  async publishBulk(user: CurrentUser, dto: BulkPublishReportCardsDto) {
    this.assertCanPublish(user);

    const enrollments = await this.enrollmentsRepo.find({
      where: {
        schoolId: user.schoolId,
        sectionId: dto.sectionId,
        academicYearId: dto.academicYearId,
      },
      relations: { student: true },
      order: { student: { firstName: 'ASC', lastName: 'ASC' } },
    });

    const skipIncomplete = dto.skipIncomplete ?? true;
    const published: Array<{ studentId: string; reportCardId: string }> = [];
    const skippedIncomplete: Array<{ studentId: string; reason: string }> = [];
    const alreadyPublished: string[] = [];
    const errors: Array<{ studentId: string; reason: string }> = [];

    for (const enrollment of enrollments) {
      const studentId = enrollment.studentId;
      try {
        const existing = await this.publishedReportCardsRepo.findOne({
          where: {
            schoolId: user.schoolId,
            studentId,
            academicYearId: dto.academicYearId,
            academicTermId: dto.academicTermId ?? IsNull(),
            reportStatus: ReportCardStatus.PUBLISHED,
          },
        });
        if (existing) {
          alreadyPublished.push(studentId);
          continue;
        }

        const preview = await this.preview(user, {
          studentId,
          academicYearId: dto.academicYearId,
          academicTermId: dto.academicTermId,
        });

        if (!preview.summary.isComplete) {
          if (skipIncomplete) {
            skippedIncomplete.push({
              studentId,
              reason: 'Report card preview is incomplete',
            });
            continue;
          }
          errors.push({
            studentId,
            reason: 'Report card preview is incomplete',
          });
          continue;
        }

        const saved = await this.publishOne(user, {
          studentId,
          academicYearId: dto.academicYearId,
          academicTermId: dto.academicTermId,
        });
        published.push({ studentId, reportCardId: saved.id });
      } catch (err: unknown) {
        errors.push({
          studentId,
          reason: err instanceof Error ? err.message : 'Publish failed',
        });
      }
    }

    return {
      sectionId: dto.sectionId,
      academicYearId: dto.academicYearId,
      academicTermId: dto.academicTermId ?? null,
      summary: {
        enrolledCount: enrollments.length,
        publishedCount: published.length,
        skippedIncompleteCount: skippedIncomplete.length,
        alreadyPublishedCount: alreadyPublished.length,
        errorCount: errors.length,
      },
      published,
      skippedIncomplete,
      alreadyPublished,
      errors,
    };
  }

  private async publishOne(user: CurrentUser, dto: PublishReportCardDto) {
    const preview = await this.preview(user, dto);
    if (!preview.summary.isComplete) {
      throw new AppBadRequestException(
        'Report card preview is incomplete and cannot be published',
        AppErrorCodes.REPORT_CARD_INCOMPLETE,
      );
    }

    const existing = await this.publishedReportCardsRepo.findOne({
      where: {
        schoolId: user.schoolId,
        studentId: dto.studentId,
        academicYearId: dto.academicYearId,
        academicTermId: dto.academicTermId ?? IsNull(),
      },
    });
    if (existing?.reportStatus === ReportCardStatus.LOCKED) {
      throw new AppBadRequestException(
        'This report card is locked',
        AppErrorCodes.REPORT_CARD_LOCKED,
      );
    }

    const now = new Date();
    const row =
      existing ??
      this.publishedReportCardsRepo.create({
        schoolId: user.schoolId,
        studentId: dto.studentId,
        academicYearId: dto.academicYearId,
        academicTermId: dto.academicTermId ?? null,
        sectionId: preview.enrollment.sectionId,
        createdById: user.userId,
      });

    row.sectionId = preview.enrollment.sectionId;
    row.reportStatus = ReportCardStatus.PUBLISHED;
    row.snapshot = preview as unknown as Record<string, unknown>;
    row.averageScore =
      preview.summary.averageScore === null ||
      preview.summary.averageScore === undefined
        ? null
        : preview.summary.averageScore.toFixed(2);
    row.isComplete = preview.summary.isComplete;
    row.publishedAt = now;
    row.publishedById = user.userId;
    row.updatedById = user.userId;
    row.status = RecordStatus.ACTIVE;

    return this.publishedReportCardsRepo.save(row);
  }

  async lock(user: CurrentUser, id: string) {
    this.assertCanPublish(user);
    const report = await this.publishedReportCardsRepo.findOne({
      where: { id, schoolId: user.schoolId },
      relations: { student: true, academicYear: true, academicTerm: true },
    });
    if (!report) throw new NotFoundException('Published report card not found');
    report.reportStatus = ReportCardStatus.LOCKED;
    report.lockedAt = new Date();
    report.lockedById = user.userId;
    report.updatedById = user.userId;
    return this.publishedReportCardsRepo.save(report);
  }

  async findPublished(user: CurrentUser, query: ReportCardPreviewQueryDto) {
    await this.assertCanViewPublished(user);
    const report = await this.publishedReportCardsRepo.findOne({
      where: {
        schoolId: user.schoolId,
        studentId: query.studentId,
        academicYearId: query.academicYearId,
        academicTermId: query.academicTermId ?? IsNull(),
      },
      relations: {
        student: true,
        section: { classLevel: true, stream: true },
        academicYear: true,
        academicTerm: true,
        publishedBy: true,
        lockedBy: true,
      },
    });
    if (!report) throw new NotFoundException('Published report card not found');
    return report;
  }

  private async calculateSubjectRow(
    schoolId: string,
    query: ReportCardPreviewQueryDto,
    enrollment: SectionEnrollment,
    assignment: TeacherAssignment,
  ) {
    const formula = await this.findFormula(
      schoolId,
      query.academicYearId,
      query.academicTermId,
      enrollment.section?.classLevelId,
      assignment.subject.id,
    );
    if (!formula) {
      return {
        subject: assignment.subject,
        teacher: this.toUserSummary(assignment.teacher),
        formula: null,
        components: [],
        finalScore: null,
        grade: null,
        isComplete: false,
        message: 'No result formula configured for this scope',
      };
    }

    const components = await Promise.all(
      [...(formula.components ?? [])]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((component) =>
          this.calculateComponent(component, query, enrollment, assignment),
        ),
    );
    const finalScore = components.reduce((sum, component) => {
      const scorePercent = component.scorePercent ?? 0;
      return sum + (scorePercent * component.weightPercent) / 100;
    }, 0);
    const isComplete = components.every(
      (component) => component.scorePercent !== null,
    );
    const grade = isComplete
      ? this.gradeForScore(formula.gradingScale?.bands ?? [], finalScore)
      : null;

    return {
      subject: assignment.subject,
      teacher: this.toUserSummary(assignment.teacher),
      formula: {
        id: formula.id,
        name: formula.name,
        gradingScale: formula.gradingScale,
      },
      components,
      finalScore,
      grade,
      isComplete,
      message: isComplete ? null : 'Missing one or more score components',
    };
  }

  private async calculateComponent(
    component: ResultFormulaComponent,
    query: ReportCardPreviewQueryDto,
    enrollment: SectionEnrollment,
    assignment: TeacherAssignment,
  ) {
    const weightPercent = Number(component.weightPercent);

    if (component.componentType === ResultComponentType.GRADEBOOK_AVERAGE) {
      const assessments = await this.assessmentsRepo.find({
        where: query.academicTermId
          ? [
              {
                schoolId: enrollment.schoolId,
                sectionId: enrollment.sectionId,
                subjectId: assignment.subject.id,
                academicYearId: query.academicYearId,
                academicTermId: query.academicTermId,
              },
              {
                schoolId: enrollment.schoolId,
                sectionId: enrollment.sectionId,
                subjectId: assignment.subject.id,
                academicYearId: query.academicYearId,
                academicTermId: IsNull(),
              },
            ]
          : {
              schoolId: enrollment.schoolId,
              sectionId: enrollment.sectionId,
              subjectId: assignment.subject.id,
              academicYearId: query.academicYearId,
            },
      });
      if (!assessments.length) {
        return {
          componentType: component.componentType,
          label: 'Gradebook average',
          weightPercent,
          scorePercent: null,
          rawScore: null,
          maxScore: null,
        };
      }

      const scores = await this.assessmentScoresRepo.find({
        where: {
          assessmentId: In(assessments.map((assessment) => assessment.id)),
          studentId: query.studentId,
        },
      });
      const scoresByAssessment = new Map(
        scores.map((score) => [score.assessmentId, score]),
      );
      const percentages = assessments
        .map((assessment) => {
          const score = scoresByAssessment.get(assessment.id);
          if (!score?.score) return null;
          return (Number(score.score) / Number(assessment.maxScore)) * 100;
        })
        .filter((value): value is number => value !== null);

      return {
        componentType: component.componentType,
        label: 'Gradebook average',
        weightPercent,
        scorePercent: percentages.length
          ? percentages.reduce((sum, value) => sum + value, 0) /
            percentages.length
          : null,
        rawScore: null,
        maxScore: null,
        scoredItems: percentages.length,
        totalItems: assessments.length,
      };
    }

    if (component.componentType === ResultComponentType.FORMAL_EXAM) {
      const score = await this.examScoresRepo.findOne({
        where: {
          examPeriodId: component.examPeriodId ?? undefined,
          sectionId: enrollment.sectionId,
          subjectId: assignment.subject.id,
          studentId: query.studentId,
        },
        relations: { examPeriod: true },
      });
      const rawScore =
        score?.score === null || score?.score === undefined
          ? null
          : Number(score.score);
      const maxScore = score?.examPeriod?.maxScore
        ? Number(score.examPeriod.maxScore)
        : component.examPeriod?.maxScore
          ? Number(component.examPeriod.maxScore)
          : null;

      return {
        componentType: component.componentType,
        label: component.examPeriod?.name ?? 'Formal exam',
        examPeriodId: component.examPeriodId,
        weightPercent,
        scorePercent:
          rawScore !== null && maxScore ? (rawScore / maxScore) * 100 : null,
        rawScore,
        maxScore,
      };
    }

    return {
      componentType: component.componentType,
      label: component.componentType,
      weightPercent,
      scorePercent: null,
      rawScore: null,
      maxScore: null,
    };
  }

  private async findFormula(
    schoolId: string,
    academicYearId: string,
    academicTermId: string | undefined,
    classLevelId: string | undefined,
    subjectId: string,
  ) {
    const formulas = await this.formulasRepo.find({
      where: { schoolId, academicYearId },
      relations: {
        gradingScale: { bands: true },
        components: { examPeriod: true },
      },
    });

    return formulas
      .filter((formula) =>
        this.matchesScope(formula.academicTermId, academicTermId),
      )
      .filter((formula) =>
        this.matchesScope(formula.classLevelId, classLevelId),
      )
      .filter((formula) => this.matchesScope(formula.subjectId, subjectId))
      .sort((a, b) => this.formulaScore(b) - this.formulaScore(a))[0];
  }

  private matchesScope(
    formulaValue: string | null | undefined,
    targetValue: string | undefined,
  ) {
    return !formulaValue || formulaValue === targetValue;
  }

  private formulaScore(formula: ResultFormula) {
    return (
      (formula.subjectId ? 4 : 0) +
      (formula.classLevelId ? 2 : 0) +
      (formula.academicTermId ? 1 : 0) +
      (formula.isDefault ? 0.5 : 0)
    );
  }

  private gradeForScore(bands: GradingScaleBand[], score: number) {
    const band = bands.find(
      (item) =>
        score >= Number(item.minScore) && score <= Number(item.maxScore),
    );
    if (!band) return null;
    return {
      label: band.label,
      remark: band.remark ?? null,
      minScore: Number(band.minScore),
      maxScore: Number(band.maxScore),
    };
  }

  private async calculateAttendance(
    query: ReportCardPreviewQueryDto,
    enrollment: SectionEnrollment,
  ) {
    const sessions = await this.attendanceSessionsRepo.find({
      where: {
        schoolId: enrollment.schoolId,
        sectionId: enrollment.sectionId,
        academicYearId: query.academicYearId,
        ...(query.academicTermId
          ? { academicTermId: query.academicTermId }
          : {}),
      },
    });
    const totals: AttendanceTotals = {
      PRESENT: 0,
      ABSENT: 0,
      LATE: 0,
      EXCUSED: 0,
    };
    if (!sessions.length) return { totals, sessionsCount: 0 };

    const records = await this.attendanceRecordsRepo.find({
      where: {
        sessionId: In(sessions.map((session) => session.id)),
        studentId: query.studentId,
      },
    });
    for (const record of records) {
      if (record.attendanceStatus in totals) {
        totals[record.attendanceStatus as keyof AttendanceTotals] += 1;
      }
    }
    return { totals, sessionsCount: sessions.length };
  }

  private async assertCanPreview(
    user: CurrentUser,
    enrollment: SectionEnrollment,
  ) {
    if (
      user.permissions?.includes('manage_result_rules') ||
      user.permissions?.includes('view_result_rules') ||
      user.permissions?.includes('manage_gradebook') ||
      user.permissions?.includes('manage_exams')
    ) {
      return;
    }

    const assignment = await this.assignmentsRepo.findOne({
      where: {
        teacher: { id: user.userId, schoolId: user.schoolId },
        section: { id: enrollment.sectionId, schoolId: user.schoolId },
        academicYear: {
          id: enrollment.academicYearId,
          schoolId: user.schoolId,
        },
      },
    });
    if (!assignment) {
      throw new ForbiddenException(
        'You can only preview assigned section reports',
      );
    }
  }

  private assertCanPublish(user: CurrentUser) {
    if (
      user.permissions?.includes('manage_result_rules') ||
      user.permissions?.includes('manage_gradebook') ||
      user.permissions?.includes('manage_exams')
    ) {
      return;
    }
    throw new AppForbiddenException(
      'Missing permission to publish report cards',
      AppErrorCodes.MISSING_ANY_PERMISSION,
      {
        permissions: [
          'manage_result_rules',
          'manage_gradebook',
          'manage_exams',
        ],
      },
    );
  }

  private async assertCanViewPublished(user: CurrentUser) {
    if (
      user.permissions?.includes('manage_result_rules') ||
      user.permissions?.includes('view_result_rules') ||
      user.permissions?.includes('manage_gradebook') ||
      user.permissions?.includes('manage_exams')
    ) {
      return;
    }
    throw new AppForbiddenException(
      'Missing permission to view published reports',
      AppErrorCodes.MISSING_ANY_PERMISSION,
      {
        permissions: [
          'manage_result_rules',
          'view_result_rules',
          'manage_gradebook',
          'manage_exams',
        ],
      },
    );
  }

  private toUserSummary(user?: {
    id: string;
    firstName?: string;
    lastName?: string;
    email?: string | null;
  }) {
    if (!user) return null;
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
    };
  }
}
