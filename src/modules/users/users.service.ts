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

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'user.createdAt',
    });
  }

  async findPendingApprovals(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.usersRepo
      .createQueryBuilder('user')
      .where('user.schoolId = :schoolId', { schoolId })
      .andWhere('user.status = :status', { status: RecordStatus.PENDING })
      .andWhere('user.deletedAt IS NULL');

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'user.createdAt',
    });
  }

  async findOne(schoolId: string, id: string) {
    const user = await this.userLookupService.findScopedUserOrThrow(
      schoolId,
      id,
    );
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
