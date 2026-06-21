import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ParentProfile } from '../users/entities/parent-profile.entity';
import { SectionEnrollment } from '../academics/entities/section-enrollment.entity';
import { StudentAttendanceRecord } from '../academics/entities/student-attendance-record.entity';
import { StudentAttendanceAlert } from '../academics/entities/student-attendance-alert.entity';
import { AcademicYear } from '../academics/entities/academic-year.entity';
import { PublishedReportCard } from '../academics/entities/published-report-card.entity';
import { ParentPortalService } from './parent-portal.service';
import { ParentPortalController } from './parent-portal.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    NotificationsModule,
    TypeOrmModule.forFeature([
      ParentProfile,
      SectionEnrollment,
      StudentAttendanceRecord,
      StudentAttendanceAlert,
      AcademicYear,
      PublishedReportCard,
    ]),
  ],
  controllers: [ParentPortalController],
  providers: [ParentPortalService],
})
export class ParentPortalModule {}
