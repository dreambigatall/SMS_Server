import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SectionEnrollment } from '../academics/entities/section-enrollment.entity';
import { StudentProfile } from '../users/entities/student-profile.entity';
import { StudentPortalController } from './student-portal.controller';
import { StudentPortalService } from './student-portal.service';

@Module({
  imports: [TypeOrmModule.forFeature([StudentProfile, SectionEnrollment])],
  controllers: [StudentPortalController],
  providers: [StudentPortalService],
})
export class StudentPortalModule {}
