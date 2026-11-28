import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { PaginationService } from '../../common/services/pagination.service';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';
import { UserManagementService } from './services/user-management.service';
import { UserLookupService } from './services/user-lookup.service';

type UserRepoMock = Partial<Record<keyof Repository<User>, jest.Mock>>;

describe('UsersService', () => {
  let service: UsersService;
  let usersRepo: UserRepoMock;
  let paginationService: { paginate: jest.Mock };
  let userManagementService: {
    updateStatus: jest.Mock;
    updateStaffProfile: jest.Mock;
    updateParentProfile: jest.Mock;
    updateRoles: jest.Mock;
    remove: jest.Mock;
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
      updateRoles: jest.fn(),
      remove: jest.fn(),
    };
    userLookupService = {
      findScopedUserOrThrow: jest.fn(),
    };

    service = new UsersService(
      usersRepo as unknown as Repository<User>,
      paginationService as unknown as PaginationService,
      userManagementService as unknown as UserManagementService,
      userLookupService as unknown as UserLookupService,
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
    usersRepo.findOne!.mockResolvedValue(null);

    await expect(service.findOne('school-1', 'user-1')).rejects.toThrow(
      new NotFoundException('User not found'),
    );
    expect(usersRepo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'user-1',
          schoolId: 'school-1',
        }),
        relations: {
          roles: true,
          staffProfile: true,
          parentProfile: { students: true },
          studentProfile: { student: true },
        },
      }),
    );
  });

  it('delegates role updates to the user management workflow', async () => {
    userManagementService.updateRoles.mockResolvedValue({
      userId: 'user-1',
      roleIds: ['role-1', 'role-2'],
    });

    await expect(
      service.updateRoles('school-1', 'user-1', {
        roleIds: ['role-1', 'role-2'],
      }),
    ).resolves.toEqual({
      userId: 'user-1',
      roleIds: ['role-1', 'role-2'],
    });
    expect(userManagementService.updateRoles).toHaveBeenCalledWith(
      'school-1',
      'user-1',
      ['role-1', 'role-2'],
    );
  });

  it('delegates user removal to the user management workflow', async () => {
    userManagementService.remove.mockResolvedValue({ deleted: true });

    await expect(
      service.remove('school-1', 'user-1', 'admin-1'),
    ).resolves.toEqual({ deleted: true });
    expect(userManagementService.remove).toHaveBeenCalledWith(
      'school-1',
      'user-1',
      'admin-1',
    );
  });
});
