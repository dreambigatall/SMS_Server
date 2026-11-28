import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { School } from '../entities/school.entity';
import { User } from '../../users/entities/user.entity';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { SchoolLookupService } from './school-lookup.service';
import { assertValidStatusTransition } from '../../../common/status/status-transition';

@Injectable()
export class SchoolApprovalService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly schoolLookupService: SchoolLookupService,
  ) {}

  async updateStatus(id: string, status: RecordStatus) {
    return await this.dataSource.transaction(async (manager) => {
      const usersRepo = manager.getRepository(User);
      const school = await this.schoolLookupService.findByIdOrThrow(id);

      assertValidStatusTransition(school.status, status, 'school');
      school.status = status;
      await manager.getRepository(School).save(school);

      if (school.ownerUserId) {
        await usersRepo.update({ id: school.ownerUserId }, { status });
      }

      return { schoolId: school.id, status: school.status };
    });
  }
}
