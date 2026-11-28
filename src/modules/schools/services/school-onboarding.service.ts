import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { CreateSchoolDto } from '../dto/create-school.dto';
import { School } from '../entities/school.entity';
import { Role } from '../../roles/entities/role.entity';
import { Permission } from '../../roles/entities/permission.entity';
import { User } from '../../users/entities/user.entity';
import { DEFAULT_ROLE_TEMPLATES } from '../../roles/default-role-templates';

@Injectable()
export class SchoolOnboardingService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async createSchoolWithOwner(createSchoolDto: CreateSchoolDto) {
    try {
      return await this.dataSource.transaction(async (manager) => {
        const schoolsRepo = manager.getRepository(School);
        const rolesRepo = manager.getRepository(Role);
        const permissionsRepo = manager.getRepository(Permission);
        const usersRepo = manager.getRepository(User);

        const school = schoolsRepo.create({
          schoolName: createSchoolDto.schoolName,
          schoolCode: createSchoolDto.schoolCode,
          contactEmail: createSchoolDto.contactEmail,
        });
        const savedSchool = await schoolsRepo.save(school);

        const allPermissions = await permissionsRepo.find();
        const superAdminRole = rolesRepo.create({
          schoolId: savedSchool.id,
          name: 'Super Admin',
          description: 'System-generated role with all permissions',
          isSystemRole: true,
          permissions: allPermissions,
        });
        const savedRole = await rolesRepo.save(superAdminRole);

        for (const template of DEFAULT_ROLE_TEMPLATES) {
          const permissions = allPermissions.filter((permission) =>
            template.permissionKeys.includes(permission.key),
          );
          await rolesRepo.save(
            rolesRepo.create({
              schoolId: savedSchool.id,
              name: template.name,
              description: template.description,
              isSystemRole: true,
              permissions,
            }),
          );
        }

        const passwordHash = await bcrypt.hash(
          createSchoolDto.ownerPassword,
          10,
        );
        const ownerUser = usersRepo.create({
          schoolId: savedSchool.id,
          roleId: savedRole.id,
          email: createSchoolDto.contactEmail,
          passwordHash,
          firstName: createSchoolDto.ownerFirstName,
          lastName: createSchoolDto.ownerLastName,
          roles: [savedRole],
        });
        const savedUser = await usersRepo.save(ownerUser);

        savedSchool.ownerUserId = savedUser.id;
        await schoolsRepo.save(savedSchool);

        return {
          school: savedSchool,
          ownerUser: {
            id: savedUser.id,
            status: savedUser.status,
            schoolId: savedUser.schoolId,
            roleId: savedRole.id,
            email: savedUser.email,
            firstName: savedUser.firstName,
            lastName: savedUser.lastName,
            createdAt: savedUser.createdAt,
          },
          superAdminRole: {
            id: savedRole.id,
            schoolId: savedRole.schoolId,
            name: savedRole.name,
            createdAt: savedRole.createdAt,
          },
        };
      });
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'School code or owner email already exists',
        );
      }
      throw err;
    }
  }
}
