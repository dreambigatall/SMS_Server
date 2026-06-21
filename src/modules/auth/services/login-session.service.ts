import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from '../dto/login.dto';
import { User } from '../../users/entities/user.entity';
import { StaffProfile } from '../../users/entities/staff-profile.entity';
import { ParentProfile } from '../../users/entities/parent-profile.entity';
import { Role } from '../../roles/entities/role.entity';
import { School } from '../../schools/entities/school.entity';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { JwtPayload } from '../types/jwt-payload';
import { AppUnauthorizedException } from '../../../common/errors/app-exceptions';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import { AcademicContextService } from '../../academics/academic-context/academic-context.service';

@Injectable()
export class LoginSessionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
    private readonly academicContextService: AcademicContextService,
  ) {}

  async login(dto: LoginDto) {
    const usersRepo = this.dataSource.getRepository(User);

    const user = await usersRepo.findOne({
      where: { email: dto.email },
      relations: { roles: { permissions: true } },
    });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    if (user.status !== RecordStatus.ACTIVE) {
      throw new AppUnauthorizedException(
        user.status === RecordStatus.PENDING
          ? 'User is waiting for approval'
          : 'User account is not active',
        user.status === RecordStatus.PENDING
          ? AppErrorCodes.USER_PENDING_APPROVAL
          : AppErrorCodes.USER_NOT_ACTIVE,
        { status: user.status },
      );
    }

    return this.createSessionForUser(user);
  }

  async refresh(userId: string, schoolId: string) {
    const user = await this.findActiveUserOrThrow(userId, schoolId);
    return this.createSessionForUser(user);
  }

  async me(userId: string, schoolId: string) {
    const user = await this.findActiveUserOrThrow(userId, schoolId);
    const context = await this.buildUserContext(user);
    const onboarding =
      await this.academicContextService.onboardingSummary(schoolId);

    return {
      ...context.user,
      onboarding,
    };
  }

  private async findActiveUserOrThrow(userId: string, schoolId: string) {
    const usersRepo = this.dataSource.getRepository(User);

    const user = await usersRepo.findOne({
      where: { id: userId, schoolId, deletedAt: IsNull() },
      relations: { roles: { permissions: true } },
    });
    if (!user) throw new NotFoundException('User not found');

    if (user.status !== RecordStatus.ACTIVE) {
      throw new AppUnauthorizedException(
        user.status === RecordStatus.PENDING
          ? 'User is waiting for approval'
          : 'User account is not active',
        user.status === RecordStatus.PENDING
          ? AppErrorCodes.USER_PENDING_APPROVAL
          : AppErrorCodes.USER_NOT_ACTIVE,
        { status: user.status },
      );
    }

    return user;
  }

  private async createSessionForUser(user: User) {
    const context = await this.buildUserContext(user);
    const onboarding = await this.academicContextService.onboardingSummary(
      user.schoolId,
    );

    const payload: JwtPayload = {
      sub: user.id,
      schoolId: user.schoolId,
      permissions: context.user.permissions,
      tokenVersion: user.tokenVersion ?? 1,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: context.user,
      onboarding,
    };
  }

  private async buildUserContext(user: User) {
    const schoolsRepo = this.dataSource.getRepository(School);
    const rolesRepo = this.dataSource.getRepository(Role);

    const school = await schoolsRepo.findOne({ where: { id: user.schoolId } });
    if (!school) throw new UnauthorizedException('School not found');
    if (school.status !== RecordStatus.ACTIVE) {
      throw new AppUnauthorizedException(
        school.status === RecordStatus.PENDING
          ? 'Waiting for platform approval'
          : 'School is not active',
        school.status === RecordStatus.PENDING
          ? AppErrorCodes.SCHOOL_PENDING_PLATFORM_APPROVAL
          : AppErrorCodes.SCHOOL_NOT_ACTIVE,
        { status: school.status },
      );
    }

    let roles = user.roles ?? [];
    if (!roles.length) {
      const fallbackRole = await rolesRepo.findOne({
        where: { id: user.roleId },
        relations: { permissions: true },
      });
      if (!fallbackRole) throw new UnauthorizedException('Role not found');
      roles = [fallbackRole];
    }

    const permissions = [
      ...new Set(
        roles.flatMap((role) => role.permissions ?? []).map((p) => p.key),
      ),
    ];

    const staffProfilesRepo = this.dataSource.getRepository(StaffProfile);
    const parentProfilesRepo = this.dataSource.getRepository(ParentProfile);

    const [staffProfile, parentProfile] = await Promise.all([
      staffProfilesRepo.findOne({
        where: { userId: user.id, deletedAt: IsNull() },
      }),
      parentProfilesRepo.findOne({
        where: { userId: user.id, deletedAt: IsNull() },
        relations: { students: true },
      }),
    ]);

    const profileType = staffProfile
      ? 'STAFF'
      : parentProfile
        ? 'PARENT'
        : null;
    const children = (parentProfile?.students ?? []).map((student) => ({
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
    }));

    return {
      user: {
        id: user.id,
        schoolId: user.schoolId,
        roleId: user.roleId,
        roleIds: roles.map((role) => role.id),
        roles: roles.map((role) => ({ id: role.id, name: role.name })),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        tokenVersion: user.tokenVersion ?? 1,
        permissions,
        profileType,
        children,
      },
    };
  }
}
