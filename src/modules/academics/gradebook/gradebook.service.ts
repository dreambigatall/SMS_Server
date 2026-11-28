import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { assertNoDependencies } from '../../../common/database/dependency-checks';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Assessment } from '../entities/assessment.entity';
import { AssessmentScoreAuditLog } from '../entities/assessment-score-audit-log.entity';
import { AssessmentScore } from '../entities/assessment-score.entity';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { Section } from '../entities/section.entity';
import { Subject } from '../entities/subject.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { AssessmentScoreAuditAction } from './enums/assessment-score-audit-action.enum';
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import {
  AssessmentsQueryDto,
  GradebookAssignmentsQueryDto,
} from './dto/gradebook-query.dto';
import { SaveAssessmentScoresDto } from './dto/save-assessment-scores.dto';
import { UpdateAssessmentDto } from './dto/update-assessment.dto';

@Injectable()
export class GradebookService {
  constructor(
    @InjectRepository(Assessment)
    private readonly assessmentsRepo: Repository<Assessment>,
    @InjectRepository(AssessmentScore)
    private readonly scoresRepo: Repository<AssessmentScore>,
    @InjectRepository(AssessmentScoreAuditLog)
    private readonly scoreAuditRepo: Repository<AssessmentScoreAuditLog>,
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

  async findMyAssignments(
    user: CurrentUser,
    query: GradebookAssignmentsQueryDto,
  ) {
    const canManage = user.permissions?.includes('manage_gradebook');
    const canUseGradebook =
      canManage ||
      user.permissions?.includes('enter_grades') ||
      user.permissions?.includes('view_gradebook');

    if (canManage) {
      const assignments = await this.assignmentsRepo.find({
        where: query.academicYearId
          ? {
              academicYear: {
                id: query.academicYearId,
                schoolId: user.schoolId,
              },
            }
          : { academicYear: { schoolId: user.schoolId } },
        relations: {
          subject: true,
          section: { classLevel: true, stream: true },
          academicYear: true,
          academicTerm: true,
          teacher: true,
        },
        order: { createdAt: 'DESC' },
      });
      return assignments.map((assignment) => this.toAssignmentView(assignment));
    }

    if (!canUseGradebook) {
      await this.assertHasAnyTeacherAssignment(user, query);
    }

    const assignments = await this.assignmentsRepo.find({
      where: {
        teacher: { id: user.userId, schoolId: user.schoolId },
        ...(query.academicYearId
          ? {
              academicYear: {
                id: query.academicYearId,
                schoolId: user.schoolId,
              },
            }
          : { academicYear: { schoolId: user.schoolId } }),
      },
      relations: {
        subject: true,
        section: { classLevel: true, stream: true },
        academicYear: true,
        academicTerm: true,
      },
      order: { createdAt: 'DESC' },
    });
    return assignments.map((assignment) => this.toAssignmentView(assignment));
  }

  async createAssessment(user: CurrentUser, dto: CreateAssessmentDto) {
    await this.assertCanEditGradebook(user, dto);
    const academicTermId = await this.resolveAssessmentTermId(
      user.schoolId,
      dto.academicYearId,
      dto.academicTermId,
    );
    await this.assertScopedAssessmentIds(user.schoolId, {
      ...dto,
      academicTermId,
    });

    const assessment = this.assessmentsRepo.create({
      schoolId: user.schoolId,
      sectionId: dto.sectionId,
      subjectId: dto.subjectId,
      academicYearId: dto.academicYearId,
      academicTermId,
      title: dto.title,
      assessmentType: dto.assessmentType,
      assessmentDate: dto.assessmentDate,
      maxScore: dto.maxScore.toFixed(2),
      createdByTeacherId: user.userId,
      status: RecordStatus.ACTIVE,
      createdById: user.userId,
    });

    return this.assessmentsRepo.save(assessment);
  }

  async updateAssessment(
    user: CurrentUser,
    id: string,
    dto: UpdateAssessmentDto,
  ) {
    const assessment = await this.getAssessmentOrThrow(user.schoolId, id);
    await this.assertCanEditGradebook(user, assessment);

    if (dto.maxScore !== undefined) {
      const highest = await this.scoresRepo
        .createQueryBuilder('score')
        .select('MAX(score.score)', 'max')
        .where('score.assessmentId = :assessmentId', { assessmentId: id })
        .andWhere('score.score IS NOT NULL')
        .getRawOne<{ max: string | null }>();
      const highestScore =
        highest?.max === null || highest?.max === undefined
          ? null
          : Number(highest.max);
      if (highestScore !== null && dto.maxScore < highestScore) {
        throw new BadRequestException(
          'Max score cannot be less than an existing student score',
        );
      }
    }

    if (dto.title !== undefined) assessment.title = dto.title;
    if (dto.assessmentType !== undefined) {
      assessment.assessmentType = dto.assessmentType;
    }
    if (dto.assessmentDate !== undefined) {
      assessment.assessmentDate = dto.assessmentDate;
    }
    if (dto.maxScore !== undefined) {
      assessment.maxScore = dto.maxScore.toFixed(2);
    }
    if (dto.academicTermId !== undefined) {
      await this.assertScopedAssessmentIds(user.schoolId, {
        sectionId: assessment.sectionId,
        subjectId: assessment.subjectId,
        academicYearId: assessment.academicYearId,
        academicTermId: dto.academicTermId,
      });
      assessment.academicTermId = dto.academicTermId;
    }
    assessment.updatedById = user.userId;

    return this.assessmentsRepo.save(assessment);
  }

  async removeAssessment(user: CurrentUser, id: string) {
    const assessment = await this.getAssessmentOrThrow(user.schoolId, id);
    await this.assertCanEditGradebook(user, assessment);

    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'assessment_scores',
          table: 'assessment_scores',
          where: `"assessmentId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
      ],
      'Assessment cannot be deleted because student scores exist',
    );

    const result = await this.assessmentsRepo.softDelete({
      id,
      schoolId: user.schoolId,
    });
    if (!result.affected) throw new NotFoundException('Assessment not found');
    return { deleted: true };
  }

  async findAssessments(user: CurrentUser, query: AssessmentsQueryDto) {
    await this.assertCanViewGradebook(user, query);
    return this.assessmentsRepo.find({
      where: query.academicTermId
        ? [
            {
              schoolId: user.schoolId,
              sectionId: query.sectionId,
              subjectId: query.subjectId,
              academicYearId: query.academicYearId,
              academicTermId: query.academicTermId,
            },
            {
              schoolId: user.schoolId,
              sectionId: query.sectionId,
              subjectId: query.subjectId,
              academicYearId: query.academicYearId,
              academicTermId: IsNull(),
            },
          ]
        : {
            schoolId: user.schoolId,
            sectionId: query.sectionId,
            subjectId: query.subjectId,
            academicYearId: query.academicYearId,
          },
      relations: {
        subject: true,
        section: true,
        academicYear: true,
        academicTerm: true,
      },
      order: { assessmentDate: 'DESC', createdAt: 'DESC' },
    });
  }

  async getScoreGrid(user: CurrentUser, assessmentId: string) {
    const assessment = await this.getAssessmentOrThrow(
      user.schoolId,
      assessmentId,
    );
    await this.assertCanViewGradebook(user, assessment);

    const [roster, scores] = await Promise.all([
      this.enrollmentsRepo.find({
        where: {
          schoolId: user.schoolId,
          sectionId: assessment.sectionId,
          academicYearId: assessment.academicYearId,
        },
        relations: { student: true },
        order: { student: { firstName: 'ASC', lastName: 'ASC' } },
      }),
      this.scoresRepo.find({
        where: { assessmentId: assessment.id },
        relations: { student: true, gradedBy: true },
      }),
    ]);

    return {
      assessment,
      roster,
      scores: scores.map((score) => this.toScoreView(score)),
      canEdit: await this.canEditGradebook(user, assessment),
      meta: this.buildRosterMeta(roster.length),
    };
  }

  async findPendingAssessments(
    user: CurrentUser,
    academicYearId?: string,
  ) {
    const assignments = await this.findMyAssignments(user, { academicYearId });
    if (!assignments.length) return [];

    const assessments = await this.assessmentsRepo.find({
      where: assignments.map((assignment) => ({
        schoolId: user.schoolId,
        sectionId: assignment.sectionId,
        subjectId: assignment.subjectId,
        academicYearId: assignment.academicYearId,
      })),
      order: { assessmentDate: 'DESC', createdAt: 'DESC' },
    });

    const pending = await Promise.all(
      assessments.map(async (assessment) => {
        const [rosterCount, scoredCount] = await Promise.all([
          this.enrollmentsRepo.count({
            where: {
              schoolId: user.schoolId,
              sectionId: assessment.sectionId,
              academicYearId: assessment.academicYearId,
            },
          }),
          this.scoresRepo
            .createQueryBuilder('score')
            .where('score.assessmentId = :assessmentId', {
              assessmentId: assessment.id,
            })
            .andWhere('score.score IS NOT NULL')
            .getCount(),
        ]);

        const missingCount = Math.max(rosterCount - scoredCount, 0);
        if (missingCount === 0) return null;

        return {
          assessmentId: assessment.id,
          title: assessment.title,
          assessmentType: assessment.assessmentType,
          sectionId: assessment.sectionId,
          subjectId: assessment.subjectId,
          academicYearId: assessment.academicYearId,
          academicTermId: assessment.academicTermId ?? null,
          rosterCount,
          scoredCount,
          missingCount,
          canEdit: await this.canEditGradebook(user, assessment),
        };
      }),
    );

    return pending.filter(
      (row): row is NonNullable<typeof row> => row !== null,
    );
  }

  async saveScores(
    user: CurrentUser,
    assessmentId: string,
    dto: SaveAssessmentScoresDto,
  ) {
    const assessment = await this.getAssessmentOrThrow(
      user.schoolId,
      assessmentId,
    );
    await this.assertCanEditGradebook(user, assessment);
    const maxScore = Number(assessment.maxScore);
    const roster = await this.enrollmentsRepo.find({
      where: {
        schoolId: user.schoolId,
        sectionId: assessment.sectionId,
        academicYearId: assessment.academicYearId,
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
        throw new BadRequestException(
          'Score cannot exceed assessment max score',
        );
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const existing = await manager.find(AssessmentScore, {
        where: { assessmentId: assessment.id },
      });
      const existingByStudent = new Map(
        existing.map((score) => [score.studentId, score]),
      );
      const now = new Date();
      const saved: AssessmentScore[] = [];

      for (const input of dto.scores) {
        const existingScore = existingByStudent.get(input.studentId);
        const previousScore = existingScore?.score ?? null;
        const previousNote = existingScore?.note ?? null;
        const row =
          existingScore ??
          manager.create(AssessmentScore, {
            assessmentId: assessment.id,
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
            manager.create(AssessmentScoreAuditLog, {
              assessmentId: assessment.id,
              assessmentScoreId: savedScore.id,
              studentId: savedScore.studentId,
              action: existingScore
                ? AssessmentScoreAuditAction.UPDATED
                : AssessmentScoreAuditAction.CREATED,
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

  private async resolveAssessmentTermId(
    schoolId: string,
    academicYearId: string,
    academicTermId?: string | null,
  ) {
    if (academicTermId) return academicTermId;

    const currentTerm =
      (await this.termsRepo.findOne({
        where: { schoolId, academicYearId, isCurrent: true },
      })) ??
      (await this.termsRepo.findOne({
        where: { schoolId, academicYearId },
        order: { sortOrder: 'ASC' },
      }));

    return currentTerm?.id ?? null;
  }

  private async assertScopedAssessmentIds(
    schoolId: string,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    const [section, subject, year] = await Promise.all([
      this.sectionsRepo.findOne({ where: { id: input.sectionId, schoolId } }),
      this.subjectsRepo.findOne({ where: { id: input.subjectId, schoolId } }),
      this.yearsRepo.findOne({ where: { id: input.academicYearId, schoolId } }),
    ]);
    if (!section) throw new BadRequestException('Section not found');
    if (!subject) throw new BadRequestException('Subject not found');
    if (!year) throw new BadRequestException('Academic year not found');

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

  private async assertCanViewGradebook(
    user: CurrentUser,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    if (user.permissions?.includes('manage_gradebook')) return;
    const isAssigned = await this.isAssignedTeacher(user, input);
    if (isAssigned) return;
    if (
      !user.permissions?.includes('enter_grades') &&
      !user.permissions?.includes('view_gradebook')
    ) {
      throw new ForbiddenException(
        'Missing one of permissions: enter_grades, view_gradebook',
      );
    }
    throw new ForbiddenException(
      'You can only access gradebook for your assigned subject sections',
    );
  }

  private async assertCanEditGradebook(
    user: CurrentUser,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    if (user.permissions?.includes('manage_gradebook')) return;
    const isAssigned = await this.isAssignedTeacher(user, input);
    if (isAssigned) return;
    if (!user.permissions?.includes('enter_grades')) {
      throw new ForbiddenException('Missing permission: enter_grades');
    }
    throw new ForbiddenException(
      'You can only enter grades for your assigned subject sections',
    );
  }

  private async canEditGradebook(
    user: CurrentUser,
    input: {
      sectionId: string;
      subjectId: string;
      academicYearId: string;
      academicTermId?: string | null;
    },
  ) {
    try {
      await this.assertCanEditGradebook(user, input);
      return true;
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

  private async assertHasAnyTeacherAssignment(
    user: CurrentUser,
    query: GradebookAssignmentsQueryDto,
  ) {
    const assignment = await this.assignmentsRepo.findOne({
      where: {
        teacher: { id: user.userId, schoolId: user.schoolId },
        ...(query.academicYearId
          ? {
              academicYear: {
                id: query.academicYearId,
                schoolId: user.schoolId,
              },
            }
          : { academicYear: { schoolId: user.schoolId } }),
      },
    });
    if (!assignment) {
      throw new ForbiddenException(
        'Missing one of permissions: enter_grades, view_gradebook, manage_gradebook',
      );
    }
  }

  private async getAssessmentOrThrow(schoolId: string, id: string) {
    const assessment = await this.assessmentsRepo.findOne({
      where: { id, schoolId },
      relations: {
        section: true,
        subject: true,
        academicYear: true,
        academicTerm: true,
      },
    });
    if (!assessment) throw new NotFoundException('Assessment not found');
    return assessment;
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

  private toScoreView(score: AssessmentScore) {
    return {
      id: score.id,
      assessmentId: score.assessmentId,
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
}
