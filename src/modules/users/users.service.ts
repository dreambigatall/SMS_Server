import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { UpdateUserDto } from './dto/update-user.dto';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { StaffProfile } from './entities/staff-profile.entity';
import { ParentProfile } from './entities/parent-profile.entity';
import { UpdateStaffProfileDto } from './dto/update-staff-profile.dto';
import { UpdateParentProfileDto } from './dto/update-parent-profile.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    @InjectRepository(StaffProfile)
    private readonly staffProfilesRepo: Repository<StaffProfile>,
    @InjectRepository(ParentProfile)
    private readonly parentProfilesRepo: Repository<ParentProfile>,
  ) {}

  async findAll(schoolId: string) {
    const users = await this.usersRepo.find({
      where: { schoolId },
      order: { createdAt: 'DESC' },
    });
    return users.map((u) => this.toSafeUser(u));
  }

  async findPendingApprovals(schoolId: string) {
    const users = await this.usersRepo.find({
      where: { schoolId, status: RecordStatus.PENDING },
      order: { createdAt: 'ASC' },
    });
    return users.map((u) => this.toSafeUser(u));
  }

  async findOne(schoolId: string, id: string) {
    const user = await this.usersRepo.findOne({ where: { id, schoolId } });
    if (!user) throw new NotFoundException('User not found');
    return this.toSafeUser(user);
  }

  async updateStatus(schoolId: string, id: string, dto: UpdateUserDto) {
    const user = await this.usersRepo.findOne({ where: { id, schoolId } });
    if (!user) throw new NotFoundException('User not found');

    user.status = dto.status;
    await this.usersRepo.save(user);

    return { userId: user.id, status: user.status };
  }

  async updateStaffProfile(
    schoolId: string,
    userId: string,
    dto: UpdateStaffProfileDto,
  ) {
    const user = await this.usersRepo.findOne({
      where: { id: userId, schoolId },
    });
    if (!user) throw new NotFoundException('User not found');

    const profile = await this.staffProfilesRepo.findOne({ where: { userId } });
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
    const user = await this.usersRepo.findOne({
      where: { id: userId, schoolId },
    });
    if (!user) throw new NotFoundException('User not found');

    const profile = await this.parentProfilesRepo.findOne({
      where: { userId },
    });
    if (!profile) throw new NotFoundException('Parent profile not found');

    profile.occupation = dto.occupation ?? profile.occupation ?? null;
    profile.homeAddress = dto.homeAddress ?? profile.homeAddress ?? null;
    profile.nationalId = dto.nationalId ?? profile.nationalId ?? null;

    return await this.parentProfilesRepo.save(profile);
  }

  private toSafeUser(user: User) {
    return {
      id: user.id,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      createdById: user.createdById,
      updatedById: user.updatedById,
      schoolId: user.schoolId,
      roleId: user.roleId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
    };
  }
}
