import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { DataSource, ObjectLiteral, Repository } from 'typeorm';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ExamPeriod } from '../entities/exam-period.entity';
import { ExamPeriodSection } from '../entities/exam-period-section.entity';
import { ExamScore } from '../entities/exam-score.entity';
import { ExamScoreAuditLog } from '../entities/exam-score-audit-log.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { Section } from '../entities/section.entity';
import { Subject } from '../entities/subject.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { ExamPeriodStatus } from './enums/exam-period-status.enum';
import { ExamsService } from './exams.service';

type MockRepo<T extends ObjectLiteral> = Partial<
  Record<keyof Repository<T>, jest.Mock>
>;

describe('ExamsService', () => {
  let service: ExamsService;
  let examPeriodsRepo: MockRepo<ExamPeriod>;
  let examPeriodSectionsRepo: MockRepo<ExamPeriodSection>;
  let examScoresRepo: MockRepo<ExamScore>;
  let examScoreAuditRepo: MockRepo<ExamScoreAuditLog>;
  let assignmentsRepo: MockRepo<TeacherAssignment>;
  let enrollmentsRepo: MockRepo<SectionEnrollment>;
  let sectionsRepo: MockRepo<Section>;
  let subjectsRepo: MockRepo<Subject>;
  let yearsRepo: MockRepo<AcademicYear>;
  let termsRepo: MockRepo<AcademicTerm>;
  let dataSource: Pick<DataSource, 'transaction'>;

  const adminUser: CurrentUser = {
    userId: 'user-1',
    schoolId: 'school-1',
    permissions: ['manage_exams'],
  };

  const period: ExamPeriod = {
    id: 'period-1',
    schoolId: 'school-1',
    academicYearId: 'year-1',
    academicTermId: null,
    name: 'Midterm',
    startDate: '2026-01-01',
    endDate: '2026-01-15',
    maxScore: '100.00',
    examStatus: ExamPeriodStatus.OPEN,
    createdByUserId: 'user-1',
    sections: [{ sectionId: 'section-1' } as ExamPeriodSection],
  } as ExamPeriod;

  beforeEach(() => {
    examPeriodsRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
    };
    examPeriodSectionsRepo = {};
    examScoresRepo = {
      find: jest.fn(),
    };
    examScoreAuditRepo = {};
    assignmentsRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
    };
    enrollmentsRepo = {
      find: jest.fn(),
    };
    sectionsRepo = {};
    subjectsRepo = {};
    yearsRepo = {};
    termsRepo = {};
    dataSource = {
      transaction: jest.fn(),
    };

    service = new ExamsService(
      examPeriodsRepo as unknown as Repository<ExamPeriod>,
      examPeriodSectionsRepo as unknown as Repository<ExamPeriodSection>,
      examScoresRepo as unknown as Repository<ExamScore>,
      examScoreAuditRepo as unknown as Repository<ExamScoreAuditLog>,
      assignmentsRepo as unknown as Repository<TeacherAssignment>,
      enrollmentsRepo as unknown as Repository<SectionEnrollment>,
      sectionsRepo as unknown as Repository<Section>,
      subjectsRepo as unknown as Repository<Subject>,
      yearsRepo as unknown as Repository<AcademicYear>,
      termsRepo as unknown as Repository<AcademicTerm>,
      dataSource as DataSource,
    );
  });

  it('reports missing exam scores for enrolled students without scores', async () => {
    examPeriodsRepo.findOne!.mockResolvedValue(period);
    assignmentsRepo.find!.mockResolvedValue([
      {
        section: { id: 'section-1', name: 'A' },
        subject: { id: 'subject-1', name: 'Math' },
      },
    ]);
    enrollmentsRepo.find!.mockResolvedValue([
      {
        studentId: 'student-1',
        student: { firstName: 'Ada', lastName: 'Lovelace' },
      },
      {
        studentId: 'student-2',
        student: { firstName: 'Grace', lastName: 'Hopper' },
      },
    ]);
    examScoresRepo.find!.mockResolvedValue([
      { studentId: 'student-1', score: '85.00' },
    ]);

    await expect(
      service.getMissingScores(adminUser, 'period-1', {}),
    ).resolves.toMatchObject({
      summary: {
        totalExpected: 2,
        totalMissing: 1,
        incompleteGrids: 1,
      },
      grids: [
        {
          missingCount: 1,
          missingStudents: [{ studentId: 'student-2' }],
        },
      ],
    });
  });

  it('rejects exam score save when period is locked', async () => {
    examPeriodsRepo.findOne!.mockResolvedValue({
      ...period,
      examStatus: ExamPeriodStatus.LOCKED,
    });

    await expect(
      service.saveScores(adminUser, 'period-1', {
        sectionId: 'section-1',
        subjectId: 'subject-1',
        academicYearId: 'year-1',
        scores: [{ studentId: 'student-1', score: 80 }],
      }),
    ).rejects.toThrow(new BadRequestException('This exam period is locked'));
  });

  it('rejects exam score above max score', async () => {
    examPeriodsRepo.findOne!.mockResolvedValue(period);
    enrollmentsRepo.find!.mockResolvedValue([{ studentId: 'student-1' }]);

    await expect(
      service.saveScores(adminUser, 'period-1', {
        sectionId: 'section-1',
        subjectId: 'subject-1',
        academicYearId: 'year-1',
        scores: [{ studentId: 'student-1', score: 150 }],
      }),
    ).rejects.toThrow(
      new BadRequestException('Score cannot exceed exam max score'),
    );
  });

  it('rejects scores for students not enrolled in the section', async () => {
    examPeriodsRepo.findOne!.mockResolvedValue(period);
    enrollmentsRepo.find!.mockResolvedValue([{ studentId: 'student-1' }]);

    await expect(
      service.saveScores(adminUser, 'period-1', {
        sectionId: 'section-1',
        subjectId: 'subject-1',
        academicYearId: 'year-1',
        scores: [{ studentId: 'student-2', score: 80 }],
      }),
    ).rejects.toThrow(
      new BadRequestException('One or more students are not enrolled'),
    );
  });

  it('requires exam access permission for missing scores', async () => {
    examPeriodsRepo.findOne!.mockResolvedValue(period);
    assignmentsRepo.findOne!.mockResolvedValue(null);

    await expect(
      service.getMissingScores(
        { ...adminUser, permissions: [] },
        'period-1',
        {},
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
