import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { CreateRoleDto } from './dto/create-role.dto';
import { AssignPermissionsDto } from './dto/assign-permissions.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { DataSource, In, Repository } from 'typeorm';
import { Role } from './entities/role.entity';
import { Permission } from './entities/permission.entity';
import { assertNoDependencies } from '../../common/database/dependency-checks';
import { PaginationQueryDto } from '../../common/dtos/pagination.dto';
import { PaginationService } from '../../common/services/pagination.service';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly rolesRepo: Repository<Role>,
    @InjectRepository(Permission)
    private readonly permissionsRepo: Repository<Permission>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly paginationService: PaginationService,
  ) {}

  async create(schoolId: string, createRoleDto: CreateRoleDto) {
    return await this.dataSource.transaction(async (manager) => {
      const rolesRepo = manager.getRepository(Role);
      const permissionsRepo = manager.getRepository(Permission);

      const permissions = await permissionsRepo.find({
        where: { id: In(createRoleDto.permissionIds) },
      });
      if (permissions.length !== createRoleDto.permissionIds.length) {
        throw new BadRequestException('One or more permissions not found');
      }

      const role = rolesRepo.create({
        schoolId,
        name: createRoleDto.name,
        description: createRoleDto.description ?? null,
        isSystemRole: false,
        permissions,
      });

      try {
        return await rolesRepo.save(role);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException(
            'Role name already exists in this school',
          );
        }
        throw err;
      }
    });
  }

  async findAll(schoolId: string, pagination: PaginationQueryDto) {
    const qb = this.rolesRepo
      .createQueryBuilder('role')
      .leftJoinAndSelect('role.permissions', 'permissions')
      .where('role.schoolId = :schoolId', { schoolId })
      .andWhere('role.deletedAt IS NULL');

    if (pagination.search) {
      qb.andWhere(
        '(role.name ILIKE :search OR role.description ILIKE :search)',
        {
          search: `%${pagination.search}%`,
        },
      );
    }

    if (pagination.status) {
      qb.andWhere('role.status = :status', { status: pagination.status });
    }

    return this.paginationService.paginate(qb, pagination, {
      defaultSortBy: 'role.createdAt',
    });
  }

  async findOne(schoolId: string, id: string) {
    const role = await this.rolesRepo.findOne({
      where: { id, schoolId },
      relations: { permissions: true },
    });
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async update(schoolId: string, id: string, updateRoleDto: UpdateRoleDto) {
    return await this.dataSource.transaction(async (manager) => {
      const rolesRepo = manager.getRepository(Role);
      const permissionsRepo = manager.getRepository(Permission);

      const role = await rolesRepo.findOne({
        where: { id, schoolId },
        relations: { permissions: true },
      });
      if (!role) throw new NotFoundException('Role not found');

      if (role.isSystemRole) {
        if (
          typeof updateRoleDto.name === 'string' &&
          updateRoleDto.name !== role.name
        ) {
          throw new BadRequestException('System role name cannot be modified');
        }
        if (
          typeof updateRoleDto.description === 'string' &&
          (updateRoleDto.description ?? null) !== (role.description ?? null)
        ) {
          throw new BadRequestException(
            'System role description cannot be modified',
          );
        }
        const isPermissionUpdate = Array.isArray(updateRoleDto.permissionIds);
        const hasMetadataOnly =
          !isPermissionUpdate &&
          (typeof updateRoleDto.name === 'string' ||
            typeof updateRoleDto.description === 'string');
        if (!isPermissionUpdate && !hasMetadataOnly) {
          throw new BadRequestException(
            'System roles can only have their permissions updated',
          );
        }
      } else {
        if (typeof updateRoleDto.name === 'string') {
          role.name = updateRoleDto.name;
        }
        if (typeof updateRoleDto.description === 'string') {
          role.description = updateRoleDto.description;
        }
      }

      if (Array.isArray(updateRoleDto.permissionIds)) {
        const permissions = await permissionsRepo.find({
          where: { id: In(updateRoleDto.permissionIds) },
        });
        if (permissions.length !== updateRoleDto.permissionIds.length) {
          throw new BadRequestException('One or more permissions not found');
        }
        role.permissions = permissions;
      }

      try {
        const saved = await rolesRepo.save(role);
        if (Array.isArray(updateRoleDto.permissionIds)) {
          await this.bumpTokenVersionForRoleUsers(manager, role.id);
        }
        return saved;
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException(
            'Role name already exists in this school',
          );
        }
        throw err;
      }
    });
  }

  async assignPermissions(
    schoolId: string,
    id: string,
    dto: AssignPermissionsDto,
  ) {
    return await this.update(schoolId, id, {
      permissionIds: dto.permissionIds,
    });
  }

  async remove(schoolId: string, id: string) {
    const role = await this.rolesRepo.findOne({ where: { id, schoolId } });
    if (!role) throw new NotFoundException('Role not found');
    if (role.isSystemRole) {
      throw new BadRequestException('System roles cannot be deleted');
    }

    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'users_primary_role',
          table: 'users',
          where: `"roleId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'users_additional_roles',
          table: 'user_roles',
          where: `
            "roleId" = $1
            AND "userId" IN (
              SELECT "id"
              FROM "users"
              WHERE "deletedAt" IS NULL
            )
          `,
          params: [id],
        },
        {
          name: 'invite_codes_primary_role',
          table: 'invite_codes',
          where: `"roleId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'invite_code_roles',
          table: 'invite_code_roles',
          where: `
            "roleId" = $1
            AND "inviteCodeId" IN (
              SELECT "id"
              FROM "invite_codes"
              WHERE "deletedAt" IS NULL
            )
          `,
          params: [id],
        },
      ],
      'Role cannot be deleted because users or invite codes still depend on it',
    );

    await this.dataSource.transaction(async (manager) => {
      await this.bumpTokenVersionForRoleUsers(manager, id);
      await manager.getRepository(Role).softDelete({ id, schoolId });
    });
    return { deleted: true };
  }

  private async bumpTokenVersionForRoleUsers(
    manager: Pick<DataSource, 'query'>,
    roleId: string,
  ) {
    await manager.query(
      `
        UPDATE "users"
        SET "tokenVersion" = "tokenVersion" + 1
        WHERE "roleId" = $1
          OR "id" IN (
            SELECT "userId"
            FROM "user_roles"
            WHERE "roleId" = $1
          )
      `,
      [roleId],
    );
  }
}
