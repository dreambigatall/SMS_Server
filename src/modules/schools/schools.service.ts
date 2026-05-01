import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { CreateSchoolDto } from './dto/create-school.dto';
import { UpdateSchoolDto } from './dto/update-school.dto';
import { School } from './entities/school.entity';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Role } from '../roles/entities/role.entity';
import { Permission } from '../roles/entities/permission.entity';
import { User } from '../users/entities/user.entity';
import { RecordStatus } from '../../common/enums/record-status.enum';

@Injectable()
export class SchoolsService {
  constructor(
    @InjectRepository(School)
    private readonly schoolsRepo: Repository<School>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async create(createSchoolDto: CreateSchoolDto) {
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
            roleId: savedUser.roleId,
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
      // Basic uniqueness conflict mapping (schoolCode unique, email unique, role unique-per-school).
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

  async updateStatus(id: string, status: RecordStatus) {
    return await this.dataSource.transaction(async (manager) => {
      const schoolsRepo = manager.getRepository(School);
      const usersRepo = manager.getRepository(User);

      const school = await schoolsRepo.findOne({ where: { id } });
      if (!school) throw new NotFoundException('School not found');

      school.status = status;
      await schoolsRepo.save(school);

      if (school.ownerUserId) {
        await usersRepo.update({ id: school.ownerUserId }, { status });
      }

      return { schoolId: school.id, status: school.status };
    });
  }

  async findAll() {
    return await this.schoolsRepo.find({ order: { createdAt: 'DESC' } });
  }

  async findOne(id: string) {
    const school = await this.schoolsRepo.findOne({ where: { id } });
    if (!school) throw new NotFoundException('School not found');
    return school;
  }

  async update(id: string, updateSchoolDto: UpdateSchoolDto) {
    const school = await this.schoolsRepo.preload({
      id,
      schoolName: updateSchoolDto.schoolName,
      schoolCode: updateSchoolDto.schoolCode,
      contactEmail: updateSchoolDto.contactEmail,
    });
    if (!school) throw new NotFoundException('School not found');
    return await this.schoolsRepo.save(school);
  }

  async remove(id: string) {
    const result = await this.schoolsRepo.delete({ id });
    if (!result.affected) throw new NotFoundException('School not found');
    return { deleted: true };
  }
}
