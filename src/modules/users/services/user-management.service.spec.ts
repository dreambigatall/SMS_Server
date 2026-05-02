import { NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ParentProfile } from '../entities/parent-profile.entity';
import { StaffProfile } from '../entities/staff-profile.entity';
import { User } from '../entities/user.entity';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { UserManagementService } from './user-management.service';

type UserRepoMock = Partial<Record<keyof Repository<User>, jest.Mock>>;
type StaffRepoMock = Partial<Record<keyof Repository<StaffProfile>, jest.Mock>>;
type ParentRepoMock = Partial<Record<keyof Repository<ParentProfile>, jest.Mock>>;

describe('UserManagementService', () => {
  let service: UserManagementService;
  let usersRepo: UserRepoMock;
  let staffProfilesRepo: StaffRepoMock;
  let parentProfilesRepo: ParentRepoMock;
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
    userLookupService = {
      findScopedUserOrThrow: jest.fn(),
    };

    service = new UserManagementService(
      usersRepo as Repository<User>,
      staffProfilesRepo as Repository<StaffProfile>,
      parentProfilesRepo as Repository<ParentProfile>,
      userLookupService,
    );
  });

  it('updates scoped user status', async () => {
    const user = { id: 'user-1', status: RecordStatus.PENDING };
    userLookupService.findScopedUserOrThrow.mockResolvedValue(user);
    usersRepo.save!.mockResolvedValue({ ...user, status: RecordStatus.ACTIVE });

    await expect(
      service.updateStatus('school-1', 'user-1', { status: RecordStatus.ACTIVE }),
    ).resolves.toEqual({ userId: 'user-1', status: RecordStatus.ACTIVE });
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
});
