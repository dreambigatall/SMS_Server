import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { CreateInviteCodeDto } from './dto/create-invite-code.dto';
import { UpdateInviteCodeDto } from './dto/update-invite-code.dto';
import { DataSource, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { InviteCode } from './entities/invite-code.entity';
import { Role } from '../roles/entities/role.entity';
import { Student } from '../students/entities/student.entity';
import { ProfileType } from '../../common/enums/profile-type.enum';
import { PaginationQueryDto } from '../../common/dtos/pagination.dto';
import { PaginationService } from '../../common/services/pagination.service';

@Injectable()
export class InviteCodesService {
  constructor(
    @InjectRepository(InviteCode)
    private readonly inviteCodesRepo: Repository<InviteCode>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly paginationService: PaginationService,
  ) {}

  private resolveRequestedRoleIds(
    dto: CreateInviteCodeDto | UpdateInviteCodeDto,
  ) {
    const roleIds = dto.roleIds?.length
      ? dto.roleIds
      : dto.roleId
        ? [dto.roleId]
        : [];
    return [...new Set(roleIds)];
  }

  async generate(
    schoolId: string,
    createdById: string | undefined,
    dto: CreateInviteCodeDto,
  ) {
    if (dto.profileType === ProfileType.PARENT && !dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId is required when profileType is PARENT',
      );
    }
    if (dto.profileType === ProfileType.STAFF && dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId must not be set when profileType is STAFF',
      );
    }

    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException('expiresAt must be a valid date');
    }

    return await this.dataSource.transaction(async (manager) => {
      const rolesRepo = manager.getRepository(Role);
      const studentsRepo = manager.getRepository(Student);
      const inviteCodesRepo = manager.getRepository(InviteCode);

      const requestedRoleIds = this.resolveRequestedRoleIds(dto);
      if (!requestedRoleIds.length) {
        throw new BadRequestException('At least one role is required');
      }

      const roles = await rolesRepo
        .createQueryBuilder('role')
        .where('role.schoolId = :schoolId', { schoolId })
        .andWhere('role.id IN (:...roleIds)', { roleIds: requestedRoleIds })
        .getMany();
      if (roles.length !== requestedRoleIds.length) {
        throw new NotFoundException(
          'One or more roles not found for this school',
        );
      }

      if (dto.profileType === ProfileType.PARENT) {
        const student = await studentsRepo.findOne({
          where: { id: dto.linkedStudentId!, schoolId },
        });
        if (!student) {
          throw new NotFoundException(
            'Linked student not found for this school',
          );
        }
      }

      const code = await this.generateUniqueCode(inviteCodesRepo);

      const entity = inviteCodesRepo.create({
        schoolId,
        roleId: roles[0].id,
        roles,
        code,
        profileType: dto.profileType,
        linkedStudentId: dto.linkedStudentId ?? null,
        maxUses: dto.maxUses ?? 1,
        usesCount: 0,
        expiresAt,
        createdById: createdById ?? null,
      });

      try {
        return await inviteCodesRepo.save(entity);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException('Invite code collision, try again');
        }
        throw err;
      }
    });
  }

  async findAll(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.inviteCodesRepo
      .createQueryBuilder('inviteCode')
      .leftJoinAndSelect('inviteCode.role', 'role')
      .leftJoinAndSelect('inviteCode.roles', 'roles')
      .leftJoinAndSelect('inviteCode.linkedStudent', 'linkedStudent')
      .where('inviteCode.schoolId = :schoolId', { schoolId })
      .andWhere('inviteCode.deletedAt IS NULL');

    if (pagination.search) {
      qb.andWhere(
        '(inviteCode.code ILIKE :search OR role.name ILIKE :search OR linkedStudent.firstName ILIKE :search OR linkedStudent.lastName ILIKE :search)',
        { search: `%${pagination.search}%` },
      );
    }

    if (pagination.status) {
      qb.andWhere('inviteCode.status = :status', {
        status: pagination.status,
      });
    }

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'inviteCode.createdAt',
    });
  }

  async findOne(schoolId: string, id: string) {
    const inviteCode = await this.inviteCodesRepo.findOne({
      where: { id, schoolId },
      relations: { role: true, roles: true, linkedStudent: true },
    });
    if (!inviteCode) throw new NotFoundException('Invite code not found');
    return inviteCode;
  }

  async update(schoolId: string, id: string, dto: UpdateInviteCodeDto) {
    if (dto.profileType === ProfileType.PARENT && !dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId is required when profileType is PARENT',
      );
    }
    if (dto.profileType === ProfileType.STAFF && dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId must not be set when profileType is STAFF',
      );
    }

    return await this.dataSource.transaction(async (manager) => {
      const inviteCodesRepo = manager.getRepository(InviteCode);
      const rolesRepo = manager.getRepository(Role);
      const studentsRepo = manager.getRepository(Student);

      const inviteCode = await inviteCodesRepo.findOne({
        where: { id, schoolId },
      });
      if (!inviteCode) throw new NotFoundException('Invite code not found');

      const requestedRoleIds = this.resolveRequestedRoleIds(dto);
      if (requestedRoleIds.length) {
        const roles = await rolesRepo
          .createQueryBuilder('role')
          .where('role.schoolId = :schoolId', { schoolId })
          .andWhere('role.id IN (:...roleIds)', { roleIds: requestedRoleIds })
          .getMany();
        if (roles.length !== requestedRoleIds.length) {
          throw new NotFoundException(
            'One or more roles not found for this school',
          );
        }
        inviteCode.roleId = roles[0].id;
        inviteCode.roles = roles;
      }

      const nextProfileType = dto.profileType ?? inviteCode.profileType;
      const nextLinkedStudentId =
        dto.linkedStudentId !== undefined
          ? dto.linkedStudentId
          : inviteCode.linkedStudentId;

      if (nextProfileType === ProfileType.PARENT) {
        if (!nextLinkedStudentId) {
          throw new BadRequestException(
            'linkedStudentId is required when profileType is PARENT',
          );
        }
        const student = await studentsRepo.findOne({
          where: { id: nextLinkedStudentId, schoolId },
        });
        if (!student) {
          throw new NotFoundException(
            'Linked student not found for this school',
          );
        }
      }

      if (nextProfileType === ProfileType.STAFF && nextLinkedStudentId) {
        throw new BadRequestException(
          'linkedStudentId must not be set when profileType is STAFF',
        );
      }

      if (dto.profileType) {
        inviteCode.profileType = dto.profileType;
      }
      if (dto.linkedStudentId !== undefined) {
        inviteCode.linkedStudentId = dto.linkedStudentId ?? null;
      }
      if (dto.maxUses !== undefined) {
        if (dto.maxUses < inviteCode.usesCount) {
          throw new BadRequestException(
            'maxUses cannot be lower than current usesCount',
          );
        }
        inviteCode.maxUses = dto.maxUses;
      }
      if (dto.expiresAt !== undefined) {
        const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
        if (expiresAt && Number.isNaN(expiresAt.getTime())) {
          throw new BadRequestException('expiresAt must be a valid date');
        }
        inviteCode.expiresAt = expiresAt;
      }

      return await inviteCodesRepo.save(inviteCode);
    });
  }

  async remove(schoolId: string, id: string) {
    const result = await this.inviteCodesRepo.softDelete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Invite code not found');
    return { deleted: true };
  }

  private async generateUniqueCode(inviteCodesRepo: Repository<InviteCode>) {
    // DB unique constraint remains the final authority; crypto prevents guessable codes.
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = `INV-${randomBytes(4).toString('hex').toUpperCase()}`;
      const existing = await inviteCodesRepo.findOne({
        where: { code: candidate },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException('Failed to generate unique invite code');
  }
}
