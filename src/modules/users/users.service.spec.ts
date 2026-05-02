import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { PaginationService } from '../../common/services/pagination.service';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

type UserRepoMock = Partial<Record<keyof Repository<User>, jest.Mock>>;

describe('UsersService', () => {
  let service: UsersService;
  let usersRepo: UserRepoMock;
  let paginationService: { paginate: jest.Mock };
  let userManagementService: {
    updateStatus: jest.Mock;
    updateStaffProfile: jest.Mock;
    updateParentProfile: jest.Mock;
  };
  let userLookupService: {
    findScopedUserOrThrow: jest.Mock;
  };

  beforeEach(() => {
    usersRepo = {
      findOne: jest.fn(),
    };
    paginationService = {
      paginate: jest.fn(),
    };
    userManagementService = {
      updateStatus: jest.fn(),
      updateStaffProfile: jest.fn(),
      updateParentProfile: jest.fn(),
    };
    userLookupService = {
      findScopedUserOrThrow: jest.fn(),
    };

    service = new UsersService(
      usersRepo as Repository<User>,
      paginationService as unknown as PaginationService,
      userManagementService,
      userLookupService,
    );
  });

  it('delegates status updates to the user management workflow', async () => {
    userManagementService.updateStatus.mockResolvedValue({
      userId: 'user-1',
      status: RecordStatus.ACTIVE,
    });

    await expect(
      service.updateStatus('school-1', 'user-1', {
        status: RecordStatus.ACTIVE,
      }),
    ).resolves.toEqual({ userId: 'user-1', status: RecordStatus.ACTIVE });
    expect(userManagementService.updateStatus).toHaveBeenCalledWith(
      'school-1',
      'user-1',
      { status: RecordStatus.ACTIVE },
    );
  });

  it('delegates staff profile updates to the user management workflow', async () => {
    userManagementService.updateStaffProfile.mockResolvedValue({
      userId: 'user-1',
      employeeId: 'EMP-1',
    });

    await expect(
      service.updateStaffProfile('school-1', 'user-1', {
        employeeId: 'EMP-1',
        joiningDate: '2024-01-01',
      }),
    ).resolves.toMatchObject({
      userId: 'user-1',
      employeeId: 'EMP-1',
    });
    expect(userManagementService.updateStaffProfile).toHaveBeenCalledWith(
      'school-1',
      'user-1',
      {
        employeeId: 'EMP-1',
        joiningDate: '2024-01-01',
      },
    );
  });

  it('delegates parent profile updates to the user management workflow', async () => {
    userManagementService.updateParentProfile.mockResolvedValue({
      userId: 'user-1',
      occupation: 'Teacher',
      nationalId: '12345',
    });

    await expect(
      service.updateParentProfile('school-1', 'user-1', {
        occupation: 'Teacher',
        nationalId: '12345',
      }),
    ).resolves.toMatchObject({
      userId: 'user-1',
      occupation: 'Teacher',
      nationalId: '12345',
    });
    expect(userManagementService.updateParentProfile).toHaveBeenCalledWith(
      'school-1',
      'user-1',
      {
        occupation: 'Teacher',
        nationalId: '12345',
      },
    );
  });

  it('delegates scoped user lookups to the lookup helper', async () => {
    userLookupService.findScopedUserOrThrow.mockRejectedValue(
      new NotFoundException('User not found'),
    );

    await expect(
      service.findOne('school-1', 'user-1'),
    ).rejects.toThrow(new NotFoundException('User not found'));
    expect(userLookupService.findScopedUserOrThrow).toHaveBeenCalledWith(
      'school-1',
      'user-1',
    );
  });
});
