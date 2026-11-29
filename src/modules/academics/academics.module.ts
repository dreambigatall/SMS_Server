import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AcademicYear } from './entities/academic-year.entity';
import { AcademicTerm } from './entities/academic-term.entity';
import { AcademicStream } from './entities/academic-stream.entity';
import { ClassLevel } from './entities/class-level.entity';
import { Section } from './entities/section.entity';
import { Subject } from './entities/subject.entity';
import { TeacherAssignment } from './entities/teacher-assignment.entity';
import { HomeroomAssignment } from './entities/homeroom-assignment.entity';
import { SectionEnrollment } from './entities/section-enrollment.entity';
import { StudentAttendanceSession } from './entities/student-attendance-session.entity';
import { StudentAttendanceRecord } from './entities/student-attendance-record.entity';
import { StudentAttendanceAlert } from './entities/student-attendance-alert.entity';
import { StudentAttendanceAuditLog } from './entities/student-attendance-audit-log.entity';
import { Assessment } from './entities/assessment.entity';
import { AssessmentScore } from './entities/assessment-score.entity';
import { AssessmentScoreAuditLog } from './entities/assessment-score-audit-log.entity';
import { ExamPeriod } from './entities/exam-period.entity';
import { ExamPeriodSection } from './entities/exam-period-section.entity';
import { ExamScore } from './entities/exam-score.entity';
import { ExamScoreAuditLog } from './entities/exam-score-audit-log.entity';
import { GradingScale } from './entities/grading-scale.entity';
import { GradingScaleBand } from './entities/grading-scale-band.entity';
import { ResultFormula } from './entities/result-formula.entity';
import { ResultFormulaComponent } from './entities/result-formula-component.entity';
import { PublishedReportCard } from './entities/published-report-card.entity';
import { User } from '../users/entities/user.entity';
import { Student } from '../students/entities/student.entity';
import { AdmissionNumberSetting } from '../students/entities/admission-number-setting.entity';
import { AcademicYearsService } from './academic-years/academic-years.service';
import { AcademicYearsController } from './academic-years/academic-years.controller';
import { AcademicTermsService } from './academic-terms/academic-terms.service';
import { AcademicTermsController } from './academic-terms/academic-terms.controller';
import { AcademicStreamsService } from './academic-streams/academic-streams.service';
import { AcademicStreamsController } from './academic-streams/academic-streams.controller';
import { ClassLevelsService } from './class-levels/class-levels.service';
import { ClassLevelsController } from './class-levels/class-levels.controller';
import { SectionsService } from './sections/sections.service';
import { SectionsController } from './sections/sections.controller';
import { SubjectsService } from './subjects/subjects.service';
import { SubjectsController } from './subjects/subjects.controller';
import { TeacherAssignmentsService } from './teacher-assignments/teacher-assignments.service';
import { TeacherAssignmentsController } from './teacher-assignments/teacher-assignments.controller';
import { HomeroomAssignmentsService } from './homeroom-assignments/homeroom-assignments.service';
import { HomeroomAssignmentsController } from './homeroom-assignments/homeroom-assignments.controller';
import { SectionEnrollmentsService } from './section-enrollments/section-enrollments.service';
import { SectionEnrollmentsController } from './section-enrollments/section-enrollments.controller';
import { StudentAttendanceService } from './attendance/student-attendance.service';
import { StudentAttendanceController } from './attendance/student-attendance.controller';
import { GradebookService } from './gradebook/gradebook.service';
import { GradebookController } from './gradebook/gradebook.controller';
import { ExamsService } from './exams/exams.service';
import { ExamsController } from './exams/exams.controller';
import { ResultRulesService } from './result-rules/result-rules.service';
import { ResultRulesController } from './result-rules/result-rules.controller';
import { ReportCardsService } from './report-cards/report-cards.service';
import { ReportCardsController } from './report-cards/report-cards.controller';
import { AcademicContextService } from './academic-context/academic-context.service';
import { AcademicContextController } from './academic-context/academic-context.controller';
import { TeachingDashboardService } from './teaching-dashboard/teaching-dashboard.service';
import { TeachingDashboardController } from './teaching-dashboard/teaching-dashboard.controller';
import { OnlineExam } from './entities/online-exam.entity';
import { OnlineExamSection } from './entities/online-exam-section.entity';
import { OnlineExamQuestion } from './entities/online-exam-question.entity';
import { ExamAttempt } from './entities/exam-attempt.entity';
import { ExamAttemptAnswer } from './entities/exam-attempt-answer.entity';
import { ExamAttemptEvent } from './entities/exam-attempt-event.entity';
import { OnlineExamsService } from './online-exams/services/online-exams.service';
import { OnlineExamAttemptsService } from './online-exams/services/online-exam-attempts.service';
import { OnlineExamsController } from './online-exams/online-exams.controller';
import { StudentOnlineExamsController } from './online-exams/student-online-exams.controller';
import { SebConfigController } from './online-exams/seb-config.controller';
import { SebService } from './online-exams/seb/seb.service';
import { OnlineExamSebConfig } from './entities/online-exam-seb-config.entity';
import { OnlineExamAccommodation } from './entities/online-exam-accommodation.entity';
import { OnlineExamScoreLink } from './entities/online-exam-score-link.entity';
import { OnlineExamIntegrationService } from './online-exams/services/online-exam-integration.service';
import { QuestionBankItem } from './entities/question-bank-item.entity';
import { QuestionBankService } from './online-exams/services/question-bank.service';
import { QuestionBankController } from './online-exams/question-bank.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AcademicYear,
      AcademicTerm,
      AcademicStream,
      ClassLevel,
      Section,
      Subject,
      TeacherAssignment,
      HomeroomAssignment,
      SectionEnrollment,
      StudentAttendanceSession,
      StudentAttendanceRecord,
      StudentAttendanceAlert,
      StudentAttendanceAuditLog,
      Assessment,
      AssessmentScore,
      AssessmentScoreAuditLog,
      ExamPeriod,
      ExamPeriodSection,
      ExamScore,
      ExamScoreAuditLog,
      GradingScale,
      GradingScaleBand,
      ResultFormula,
      ResultFormulaComponent,
      PublishedReportCard,
      User,
      Student,
      AdmissionNumberSetting,
      OnlineExam,
      OnlineExamSection,
      OnlineExamQuestion,
      ExamAttempt,
      ExamAttemptAnswer,
      ExamAttemptEvent,
      OnlineExamSebConfig,
      OnlineExamAccommodation,
      OnlineExamScoreLink,
      QuestionBankItem,
    ]),
  ],
  controllers: [
    AcademicYearsController,
    AcademicTermsController,
    AcademicStreamsController,
    ClassLevelsController,
    SectionsController,
    SubjectsController,
    TeacherAssignmentsController,
    HomeroomAssignmentsController,
    SectionEnrollmentsController,
    StudentAttendanceController,
    GradebookController,
    ExamsController,
    ResultRulesController,
    ReportCardsController,
    AcademicContextController,
    TeachingDashboardController,
    OnlineExamsController,
    StudentOnlineExamsController,
    SebConfigController,
    QuestionBankController,
  ],
  providers: [
    AcademicYearsService,
    AcademicTermsService,
    AcademicStreamsService,
    ClassLevelsService,
    SectionsService,
    SubjectsService,
    TeacherAssignmentsService,
    HomeroomAssignmentsService,
    SectionEnrollmentsService,
    StudentAttendanceService,
    GradebookService,
    ExamsService,
    ResultRulesService,
    ReportCardsService,
    AcademicContextService,
    TeachingDashboardService,
    OnlineExamsService,
    OnlineExamAttemptsService,
    SebService,
    OnlineExamIntegrationService,
    QuestionBankService,
  ],
  exports: [AcademicContextService],
})
export class AcademicsModule {}
