import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { StaffProfile } from '../entities/staff-profile.entity';
import { ParentProfile } from '../entities/parent-profile.entity';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UpdateStaffProfileDto } from '../dto/update-staff-profile.dto';
import { UpdateParentProfileDto } from '../dto/update-parent-profile.dto';
import { User } from '../entities/user.entity';
import { UserLookupService } from './user-lookup.service';
import { Role } from '../../roles/entities/role.entity';
import { Student } from '../../students/entities/student.entity';
import { assertValidStatusTransition } from '../../../common/status/status-transition';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { RefreshTokenService } from '../../sessions/refresh-token.service';
import { RefreshTokenRevokeReason } from '../../sessions/entities/refresh-token.entity';

@Injectable()
export class UserManagementService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    @InjectRepository(StaffProfile)
    private readonly staffProfilesRepo: Repository<StaffProfile>,
    @InjectRepository(ParentProfile)
    private readonly parentProfilesRepo: Repository<ParentProfile>,
    @InjectRepository(Role)
    private readonly rolesRepo: Repository<Role>,
    @InjectRepository(Student)
    private readonly studentsRepo: Repository<Student>,
    private readonly userLookupService: UserLookupService,
    private readonly refreshTokenService: RefreshTokenService,
  ) {}

  async updateStatus(schoolId: string, id: string, dto: UpdateUserDto) {
    const user = await this.userLookupService.findScopedUserOrThrow(
      schoolId,
      id,
    );

    assertValidStatusTransition(user.status, dto.status, 'user');
    user.status = dto.status;
    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    await this.usersRepo.save(user);
    if (user.status !== RecordStatus.ACTIVE) {
      // A suspended/revoked user must not be able to renew their session.
      await this.refreshTokenService.revokeAllForUser(
        user.id,
        RefreshTokenRevokeReason.ACCOUNT_DISABLED,
      );
    }

    return {
      userId: user.id,
      status: user.status,
      tokenVersion: user.tokenVersion,
    };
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

  async linkStudentToParent(
    schoolId: string,
    userId: string,
    studentId: string,
  ) {
    await this.userLookupService.findScopedUserOrThrow(schoolId, userId);

    const profile = await this.parentProfilesRepo.findOne({
      where: { userId, deletedAt: IsNull() },
      relations: { students: true },
    });
    if (!profile) throw new NotFoundException('Parent profile not found');

    const student = await this.studentsRepo.findOne({
      where: { id: studentId, schoolId, deletedAt: IsNull() },
    });
    if (!student) throw new NotFoundException('Student not found');

    const alreadyLinked = profile.students?.some(
      (linked) => linked.id === studentId,
    );
    if (alreadyLinked) {
      throw new BadRequestException('Student is already linked to this parent');
    }

    profile.students = [...(profile.students ?? []), student];
    await this.parentProfilesRepo.save(profile);

    return this.toLinkedStudentSummary(student);
  }

  async unlinkStudentFromParent(
    schoolId: string,
    userId: string,
    studentId: string,
  ) {
    await this.userLookupService.findScopedUserOrThrow(schoolId, userId);

    const profile = await this.parentProfilesRepo.findOne({
      where: { userId, deletedAt: IsNull() },
      relations: { students: true },
    });
    if (!profile) throw new NotFoundException('Parent profile not found');

    const linkedStudents = profile.students ?? [];
    if (!linkedStudents.some((linked) => linked.id === studentId)) {
      throw new NotFoundException('Student is not linked to this parent');
    }
    if (linkedStudents.length <= 1) {
      throw new BadRequestException(
        'Parent must remain linked to at least one student',
      );
    }

    profile.students = linkedStudents.filter(
      (linked) => linked.id !== studentId,
    );
    await this.parentProfilesRepo.save(profile);

    return { unlinked: true, studentId };
  }

  private toLinkedStudentSummary(student: Student) {
    return {
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
    };
  }

  async updateRoles(schoolId: string, userId: string, roleIds: string[]) {
    const uniqueRoleIds = [...new Set(roleIds)];
    if (!uniqueRoleIds.length) {
      throw new BadRequestException('At least one role is required');
    }

    const user = await this.usersRepo.findOne({
      where: { id: userId, schoolId, deletedAt: IsNull() },
      relations: { roles: true },
    });
    if (!user) throw new NotFoundException('User not found');

    const roles = await this.rolesRepo.find({
      where: { id: In(uniqueRoleIds), schoolId },
    });
    if (roles.length !== uniqueRoleIds.length) {
      throw new NotFoundException(
        'One or more roles not found for this school',
      );
    }

    user.roleId = roles[0].id;
    user.roles = roles;
    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    const saved = await this.usersRepo.save(user);

    return {
      userId: saved.id,
      roleId: saved.roleId,
      roleIds: roles.map((role) => role.id),
      roles: roles.map((role) => ({ id: role.id, name: role.name })),
      tokenVersion: saved.tokenVersion,
    };
  }

  async remove(schoolId: string, userId: string, actorUserId: string) {
    if (userId === actorUserId) {
      throw new BadRequestException('You cannot delete your own user account');
    }

    const user = await this.usersRepo.findOne({
      where: { id: userId, schoolId, deletedAt: IsNull() },
    });
    if (!user) throw new NotFoundException('User not found');

    user.tokenVersion = (user.tokenVersion ?? 1) + 1;
    await this.usersRepo.save(user);
    await this.usersRepo.softDelete({ id: userId, schoolId });
    await this.refreshTokenService.revokeAllForUser(
      userId,
      RefreshTokenRevokeReason.ACCOUNT_DELETED,
    );
    return { deleted: true };
  }
}
