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

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly rolesRepo: Repository<Role>,
    @InjectRepository(Permission)
    private readonly permissionsRepo: Repository<Permission>,
    @InjectDataSource() private readonly dataSource: DataSource,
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

  async findAll(schoolId: string) {
    return await this.rolesRepo.find({
      where: { schoolId },
      relations: { permissions: true },
      order: { createdAt: 'DESC' },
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
        throw new BadRequestException('System roles cannot be modified');
      }

      if (typeof updateRoleDto.name === 'string')
        role.name = updateRoleDto.name;
      if (typeof updateRoleDto.description === 'string') {
        role.description = updateRoleDto.description;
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

    await this.rolesRepo.delete({ id, schoolId });
    return { deleted: true };
  }
}
