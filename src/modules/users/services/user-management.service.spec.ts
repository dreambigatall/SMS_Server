import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Role } from '../../roles/entities/role.entity';
import { ParentProfile } from '../entities/parent-profile.entity';
import { StaffProfile } from '../entities/staff-profile.entity';
import { User } from '../entities/user.entity';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { UserManagementService } from './user-management.service';

type UserRepoMock = Partial<Record<keyof Repository<User>, jest.Mock>>;
type StaffRepoMock = Partial<Record<keyof Repository<StaffProfile>, jest.Mock>>;
type ParentRepoMock = Partial<
  Record<keyof Repository<ParentProfile>, jest.Mock>
>;
type RoleRepoMock = Partial<Record<keyof Repository<Role>, jest.Mock>>;

describe('UserManagementService', () => {
  let service: UserManagementService;
  let usersRepo: UserRepoMock;
  let staffProfilesRepo: StaffRepoMock;
  let parentProfilesRepo: ParentRepoMock;
  let rolesRepo: RoleRepoMock;
  let userLookupService: {
    findScopedUserOrThrow: jest.Mock;
  };

  beforeEach(() => {
    usersRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    staffProfilesRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    parentProfilesRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    rolesRepo = {
      find: jest.fn(),
    };
    userLookupService = {
      findScopedUserOrThrow: jest.fn(),
    };

    service = new UserManagementService(
      usersRepo as Repository<User>,
      staffProfilesRepo as Repository<StaffProfile>,
      parentProfilesRepo as Repository<ParentProfile>,
      rolesRepo as Repository<Role>,
      userLookupService,
    );
  });

  it('updates scoped user status', async () => {
    const user = {
      id: 'user-1',
      status: RecordStatus.PENDING,
      tokenVersion: 1,
    };
    userLookupService.findScopedUserOrThrow.mockResolvedValue(user);
    usersRepo.save!.mockResolvedValue({ ...user, status: RecordStatus.ACTIVE });

    await expect(
      service.updateStatus('school-1', 'user-1', {
        status: RecordStatus.ACTIVE,
      }),
    ).resolves.toEqual({
      userId: 'user-1',
      status: RecordStatus.ACTIVE,
      tokenVersion: 2,
    });
  });

  it('rejects missing users during staff profile updates', async () => {
    userLookupService.findScopedUserOrThrow.mockRejectedValue(
      new NotFoundException('User not found'),
    );

    await expect(
      service.updateStaffProfile('school-1', 'user-1', {}),
    ).rejects.toThrow(new NotFoundException('User not found'));
  });

  it('rejects missing parent profiles', async () => {
    userLookupService.findScopedUserOrThrow.mockResolvedValue({
      id: 'user-1',
      schoolId: 'school-1',
    });
    parentProfilesRepo.findOne!.mockResolvedValue(null);

    await expect(
      service.updateParentProfile('school-1', 'user-1', {}),
    ).rejects.toThrow(new NotFoundException('Parent profile not found'));
  });

  it('updates a scoped user role set', async () => {
    const user = {
      id: 'user-1',
      schoolId: 'school-1',
      roles: [],
      tokenVersion: 1,
    };
    const roles = [
      { id: 'role-1', name: 'Teacher' },
      { id: 'role-2', name: 'Staff' },
    ];
    usersRepo.findOne!.mockResolvedValue(user);
    rolesRepo.find!.mockResolvedValue(roles);
    usersRepo.save!.mockImplementation(async (value) => value);

    await expect(
      service.updateRoles('school-1', 'user-1', ['role-1', 'role-2']),
    ).resolves.toEqual({
      userId: 'user-1',
      roleId: 'role-1',
      roleIds: ['role-1', 'role-2'],
      roles,
      tokenVersion: 2,
    });
  });

  it('soft deletes a scoped user', async () => {
    usersRepo.findOne!.mockResolvedValue({
      id: 'user-1',
      schoolId: 'school-1',
      tokenVersion: 1,
    });
    usersRepo.save!.mockImplementation(async (value) => value);
    usersRepo.softDelete = jest.fn().mockResolvedValue({ affected: 1 });

    await expect(
      service.remove('school-1', 'user-1', 'admin-1'),
    ).resolves.toEqual({ deleted: true });
    expect(usersRepo.softDelete).toHaveBeenCalledWith({
      id: 'user-1',
      schoolId: 'school-1',
    });
  });
});
