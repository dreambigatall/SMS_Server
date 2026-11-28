import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { SchoolLookupService } from './school-lookup.service';
import { SchoolApprovalService } from './school-approval.service';

describe('SchoolApprovalService', () => {
  let service: SchoolApprovalService;
  let dataSource: { transaction: jest.Mock };
  let schoolLookupService: {
    findByIdOrThrow: jest.Mock;
  };

  beforeEach(() => {
    dataSource = {
      transaction: jest.fn(),
    };
    schoolLookupService = {
      findByIdOrThrow: jest.fn(),
    };
    service = new SchoolApprovalService(
      dataSource as unknown as DataSource,
      schoolLookupService as unknown as SchoolLookupService,
    );
  });

  it('rejects updates for missing schools', async () => {
    const manager = {
      getRepository: jest.fn(),
    };
    schoolLookupService.findByIdOrThrow.mockRejectedValue(
      new NotFoundException('School not found'),
    );
    dataSource.transaction.mockImplementation(async (cb) => cb(manager));

    await expect(
      service.updateStatus('school-1', RecordStatus.ACTIVE),
    ).rejects.toThrow(new NotFoundException('School not found'));
  });

  it('propagates the school status to the owner user when present', async () => {
    const school = {
      id: 'school-1',
      ownerUserId: 'user-1',
      status: RecordStatus.PENDING,
    };
    const schoolsRepo = {
      findOne: jest.fn().mockResolvedValue(school),
      save: jest.fn().mockImplementation(async (value) => value),
    };
    const usersRepo = {
      update: jest.fn().mockResolvedValue(undefined),
    };
    schoolLookupService.findByIdOrThrow.mockResolvedValue(school);
    const manager = {
      getRepository: jest
        .fn()
        .mockReturnValueOnce(usersRepo)
        .mockReturnValueOnce(schoolsRepo),
    };
    dataSource.transaction.mockImplementation(async (cb) => cb(manager));

    await expect(
      service.updateStatus('school-1', RecordStatus.ACTIVE),
    ).resolves.toEqual({ schoolId: 'school-1', status: RecordStatus.ACTIVE });
    expect(usersRepo.update).toHaveBeenCalledWith(
      { id: 'user-1' },
      { status: RecordStatus.ACTIVE },
    );
  });
});
