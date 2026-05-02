import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SchoolsService } from './schools.service';
import { SchoolsController } from './schools.controller';
import { School } from './entities/school.entity';
import { SchoolOnboardingService } from './services/school-onboarding.service';
import { SchoolApprovalService } from './services/school-approval.service';
import { SchoolLookupService } from './services/school-lookup.service';

@Module({
  imports: [TypeOrmModule.forFeature([School])],
  controllers: [SchoolsController],
  providers: [
    SchoolsService,
    SchoolOnboardingService,
    SchoolApprovalService,
    SchoolLookupService,
  ],
})
export class SchoolsModule {}
