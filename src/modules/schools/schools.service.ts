import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { CreateSchoolDto } from './dto/create-school.dto';
import { UpdateSchoolDto } from './dto/update-school.dto';
import { School } from './entities/school.entity';
import { DataSource, Repository } from 'typeorm';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { SchoolOnboardingService } from './services/school-onboarding.service';
import { SchoolApprovalService } from './services/school-approval.service';
import { SchoolLookupService } from './services/school-lookup.service';
import { assertNoDependencies } from '../../common/database/dependency-checks';

@Injectable()
export class SchoolsService {
  constructor(
    @InjectRepository(School)
    private readonly schoolsRepo: Repository<School>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly schoolOnboardingService: SchoolOnboardingService,
    private readonly schoolApprovalService: SchoolApprovalService,
    private readonly schoolLookupService: SchoolLookupService,
  ) {}

  async create(createSchoolDto: CreateSchoolDto) {
    return await this.schoolOnboardingService.createSchoolWithOwner(
      createSchoolDto,
    );
  }

  async updateStatus(id: string, status: RecordStatus) {
    return await this.schoolApprovalService.updateStatus(id, status);
  }

  async findAll() {
    return await this.schoolsRepo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string) {
    return await this.schoolLookupService.findByIdOrThrow(id);
  }

  async update(id: string, updateSchoolDto: UpdateSchoolDto) {
    const school = await this.schoolsRepo.preload({
      id,
      schoolName: updateSchoolDto.schoolName,
      schoolCode: updateSchoolDto.schoolCode,
      contactEmail: updateSchoolDto.contactEmail,
    });
    if (!school) throw new NotFoundException('School not found');
    return await this.schoolsRepo.save(school);
  }

  async remove(id: string) {
    await this.findOne(id);
    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'users',
          table: 'users',
          where: `"schoolId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'students',
          table: 'students',
          where: `"schoolId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'roles',
          table: 'roles',
          where: `"schoolId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'invite_codes',
          table: 'invite_codes',
          where: `"schoolId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'academic_years',
          table: 'academic_years',
          where: `"schoolId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
      ],
      'School cannot be deleted because tenant data still exists',
    );
    const result = await this.schoolsRepo.softDelete({ id });
    if (!result.affected) throw new NotFoundException('School not found');
    return { deleted: true };
  }
}
