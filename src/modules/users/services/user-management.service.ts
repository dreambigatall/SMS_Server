import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { StaffProfile } from '../entities/staff-profile.entity';
import { ParentProfile } from '../entities/parent-profile.entity';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UpdateStaffProfileDto } from '../dto/update-staff-profile.dto';
import { UpdateParentProfileDto } from '../dto/update-parent-profile.dto';
import { User } from '../entities/user.entity';
import { UserLookupService } from './user-lookup.service';

@Injectable()
export class UserManagementService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    @InjectRepository(StaffProfile)
    private readonly staffProfilesRepo: Repository<StaffProfile>,
    @InjectRepository(ParentProfile)
    private readonly parentProfilesRepo: Repository<ParentProfile>,
    private readonly userLookupService: UserLookupService,
  ) {}

  async updateStatus(schoolId: string, id: string, dto: UpdateUserDto) {
    const user = await this.userLookupService.findScopedUserOrThrow(
      schoolId,
      id,
    );

    user.status = dto.status;
    await this.usersRepo.save(user);

    return { userId: user.id, status: user.status };
  }

  async updateStaffProfile(
    schoolId: string,
    userId: string,
    dto: UpdateStaffProfileDto,
  ) {
    await this.userLookupService.findScopedUserOrThrow(schoolId, userId);

    const profile = await this.staffProfilesRepo.findOne({
      where: { userId, deletedAt: IsNull() },
    });
    if (!profile) throw new NotFoundException('Staff profile not found');

    profile.employeeId = dto.employeeId ?? profile.employeeId ?? null;
    profile.department = dto.department ?? profile.department ?? null;
    profile.designation = dto.designation ?? profile.designation ?? null;
    profile.qualifications =
      dto.qualifications ?? profile.qualifications ?? null;
    profile.joiningDate = dto.joiningDate
      ? new Date(dto.joiningDate)
      : (profile.joiningDate ?? null);
    profile.salaryGrade = dto.salaryGrade ?? profile.salaryGrade ?? null;

    return await this.staffProfilesRepo.save(profile);
  }

  async updateParentProfile(
    schoolId: string,
    userId: string,
    dto: UpdateParentProfileDto,
  ) {
    await this.userLookupService.findScopedUserOrThrow(schoolId, userId);

    const profile = await this.parentProfilesRepo.findOne({
      where: { userId, deletedAt: IsNull() },
    });
    if (!profile) throw new NotFoundException('Parent profile not found');

    profile.occupation = dto.occupation ?? profile.occupation ?? null;
    profile.homeAddress = dto.homeAddress ?? profile.homeAddress ?? null;
    profile.nationalId = dto.nationalId ?? profile.nationalId ?? null;

    return await this.parentProfilesRepo.save(profile);
  }
}
