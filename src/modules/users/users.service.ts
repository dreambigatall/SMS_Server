import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { User } from './entities/user.entity';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { PaginationService } from '../../common/services/pagination.service';
import { PaginationQueryDto } from '../../common/dtos/pagination.dto';
import { UserManagementService } from './services/user-management.service';
import { UserLookupService } from './services/user-lookup.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateStaffProfileDto } from './dto/update-staff-profile.dto';
import { UpdateParentProfileDto } from './dto/update-parent-profile.dto';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    private readonly paginationService: PaginationService,
    private readonly userManagementService: UserManagementService,
    private readonly userLookupService: UserLookupService,
  ) {}

  async findAll(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.usersRepo
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.staffProfile', 'staffProfile')
      .leftJoinAndSelect('user.parentProfile', 'parentProfile')
      .leftJoinAndSelect('user.studentProfile', 'studentProfile')
      .leftJoinAndSelect('studentProfile.student', 'studentProfileStudent')
      .where('user.schoolId = :schoolId', { schoolId })
      .andWhere('user.deletedAt IS NULL');

    if (pagination.search) {
      qb.andWhere(
        '(user.firstName ILIKE :search OR user.lastName ILIKE :search OR user.email ILIKE :search)',
        { search: `%${pagination.search}%` },
      );
    }

    if (pagination.status) {
      qb.andWhere('user.status = :status', { status: pagination.status });
    }

    const result = await this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'user.createdAt',
    });
    return {
      ...result,
      data: result.data.map((user) => this.toSafeUser(user)),
    };
  }

  async findPendingApprovals(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.usersRepo
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roles', 'roles')
      .leftJoinAndSelect('user.staffProfile', 'staffProfile')
      .leftJoinAndSelect('user.parentProfile', 'parentProfile')
      .leftJoinAndSelect('user.studentProfile', 'studentProfile')
      .leftJoinAndSelect('studentProfile.student', 'studentProfileStudent')
      .where('user.schoolId = :schoolId', { schoolId })
      .andWhere('user.status = :status', { status: RecordStatus.PENDING })
      .andWhere('user.deletedAt IS NULL');

    const result = await this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'user.createdAt',
    });
    return {
      ...result,
      data: result.data.map((user) => this.toSafeUser(user)),
    };
  }

  async findOne(schoolId: string, id: string) {
    const user = await this.usersRepo.findOne({
      where: { id, schoolId, deletedAt: IsNull() },
      relations: {
        roles: true,
        staffProfile: true,
        parentProfile: { students: true },
        studentProfile: { student: true },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    return this.toSafeUser(user);
  }

  async updateStatus(schoolId: string, id: string, dto: UpdateUserDto) {
    return await this.userManagementService.updateStatus(schoolId, id, dto);
  }

  async updateStaffProfile(
    schoolId: string,
    userId: string,
    dto: UpdateStaffProfileDto,
  ) {
    return await this.userManagementService.updateStaffProfile(
      schoolId,
      userId,
      dto,
    );
  }

  async updateParentProfile(
    schoolId: string,
    userId: string,
    dto: UpdateParentProfileDto,
  ) {
    return await this.userManagementService.updateParentProfile(
      schoolId,
      userId,
      dto,
    );
  }

  async linkStudentToParent(
    schoolId: string,
    userId: string,
    studentId: string,
  ) {
    return await this.userManagementService.linkStudentToParent(
      schoolId,
      userId,
      studentId,
    );
  }

  async unlinkStudentFromParent(
    schoolId: string,
    userId: string,
    studentId: string,
  ) {
    return await this.userManagementService.unlinkStudentFromParent(
      schoolId,
      userId,
      studentId,
    );
  }

  async updateRoles(schoolId: string, id: string, dto: UpdateUserRolesDto) {
    return this.userManagementService.updateRoles(schoolId, id, dto.roleIds);
  }

  async remove(schoolId: string, id: string, actorUserId: string) {
    return this.userManagementService.remove(schoolId, id, actorUserId);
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
      roleIds: user.roles?.map((role) => role.id) ?? [user.roleId],
      roles:
        user.roles?.map((role) => ({ id: role.id, name: role.name })) ?? [],
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      profileType: user.staffProfile
        ? 'STAFF'
        : user.parentProfile
          ? 'PARENT'
          : user.studentProfile
            ? 'STUDENT'
            : null,
      mustChangePassword: user.mustChangePassword ?? false,
      staffProfile: user.staffProfile ?? null,
      parentProfile: user.parentProfile
        ? {
            id: user.parentProfile.id,
            occupation: user.parentProfile.occupation ?? null,
            homeAddress: user.parentProfile.homeAddress ?? null,
            nationalId: user.parentProfile.nationalId ?? null,
            students: (user.parentProfile.students ?? []).map((student) => ({
              id: student.id,
              firstName: student.firstName,
              lastName: student.lastName,
              admissionNumber: student.admissionNumber,
            })),
          }
        : null,
      studentProfile: user.studentProfile
        ? {
            id: user.studentProfile.id,
            studentId: user.studentProfile.studentId,
            admissionNumber:
              user.studentProfile.student?.admissionNumber ?? null,
          }
        : null,
    };
  }
}
