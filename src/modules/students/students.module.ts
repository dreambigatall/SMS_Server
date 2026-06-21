import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StudentsService } from './students.service';
import { StudentsController } from './students.controller';
import { Student } from './entities/student.entity';
import { AdmissionNumberSetting } from './entities/admission-number-setting.entity';
import { AdmissionNumberService } from './services/admission-number.service';
import { SectionEnrollment } from '../academics/entities/section-enrollment.entity';
import { AcademicYear } from '../academics/entities/academic-year.entity';
import { ClassLevel } from '../academics/entities/class-level.entity';
import { AcademicStream } from '../academics/entities/academic-stream.entity';
import { StudentAttendanceRecord } from '../academics/entities/student-attendance-record.entity';
import { AssessmentScore } from '../academics/entities/assessment-score.entity';
import { ExamScore } from '../academics/entities/exam-score.entity';
import { PublishedReportCard } from '../academics/entities/published-report-card.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Student,
      AdmissionNumberSetting,
      AcademicYear,
      ClassLevel,
      AcademicStream,
      SectionEnrollment,
      StudentAttendanceRecord,
      AssessmentScore,
      ExamScore,
      PublishedReportCard,
    ]),
  ],
  controllers: [StudentsController],
  providers: [StudentsService, AdmissionNumberService],
  exports: [AdmissionNumberService],
})
export class StudentsModule {}
