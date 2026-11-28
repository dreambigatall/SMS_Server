import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, IsNull } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from '../dto/login.dto';
import { ChangePasswordDto, StudentLoginDto } from '../dto/session.dto';
import { User } from '../../users/entities/user.entity';
import { StaffProfile } from '../../users/entities/staff-profile.entity';
import { ParentProfile } from '../../users/entities/parent-profile.entity';
import { StudentProfile } from '../../users/entities/student-profile.entity';
import { Role } from '../../roles/entities/role.entity';
import { School } from '../../schools/entities/school.entity';
import { Student } from '../../students/entities/student.entity';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { JwtPayload } from '../types/jwt-payload';
import {
  AppBadRequestException,
  AppUnauthorizedException,
} from '../../../common/errors/app-exceptions';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import { AcademicContextService } from '../../academics/academic-context/academic-context.service';
import {
  ClientMeta,
  RefreshTokenService,
} from '../../sessions/refresh-token.service';
import { RefreshTokenRevokeReason } from '../../sessions/entities/refresh-token.entity';

export const BCRYPT_ROUNDS = 10;

// Compared against when the account doesn't exist, so a missing account and a
// wrong password take the same time (prevents account enumeration).
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  'timing-equaliser-not-a-real-password',
  BCRYPT_ROUNDS,
);

export type AccountProfileType = 'STAFF' | 'PARENT' | 'STUDENT';

@Injectable()
export class LoginSessionService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
    private readonly academicContextService: AcademicContextService,
    private readonly refreshTokenService: RefreshTokenService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto, meta: ClientMeta = {}) {
    const user = await this.dataSource.getRepository(User).findOne({
      where: { email: dto.email },
      relations: { roles: { permissions: true } },
    });

    await this.verifyPasswordOrThrow(dto.password, user?.passwordHash);
    this.assertUserActive(user!);
    return this.createSessionForUser(user!, meta);
  }

  /** Students sign in with their school code + admission number. */
  async studentLogin(dto: StudentLoginDto, meta: ClientMeta = {}) {
    const user = await this.findStudentUser(
      dto.schoolCode.trim(),
      dto.admissionNumber.trim(),
    );

    await this.verifyPasswordOrThrow(dto.password, user?.passwordHash);
    this.assertUserActive(user!);
    return this.createSessionForUser(user!, meta);
  }

  async refresh(rawRefreshToken: string, meta: ClientMeta = {}) {
    const rotated = await this.refreshTokenService.rotate(
      rawRefreshToken,
      meta,
    );
    const user = await this.findActiveUserOrThrow(
      rotated.userId,
      rotated.schoolId,
    );
    return this.buildSessionResponse(user, rotated.refreshToken);
  }

  async logout(rawRefreshToken: string) {
    return this.refreshTokenService.revokeSessionByToken(rawRefreshToken);
  }

  /** Signs the user out on every device. */
  async logoutAll(userId: string, schoolId: string) {
    await this.dataSource.transaction(async (manager) => {
      await manager
        .getRepository(User)
        .increment({ id: userId, schoolId }, 'tokenVersion', 1);
      await this.refreshTokenService.revokeAllForUser(
        userId,
        RefreshTokenRevokeReason.LOGOUT_ALL,
        manager,
      );
    });
    return { loggedOut: true };
  }

  /**
   * Changes the password, signs out all other sessions, and returns a fresh
   * session for the current device.
   */
  async changePassword(
    userId: string,
    schoolId: string,
    dto: ChangePasswordDto,
    meta: ClientMeta = {},
  ) {
    const user = await this.findActiveUserOrThrow(userId, schoolId);

    const ok = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppBadRequestException(
        'Current password is incorrect',
        AppErrorCodes.INVALID_CURRENT_PASSWORD,
      );
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new AppBadRequestException(
        'New password must be different from the current password',
        AppErrorCodes.VALIDATION_ERROR,
      );
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);
    await this.dataSource.transaction(async (manager) => {
      user.passwordHash = passwordHash;
      user.mustChangePassword = false;
      user.tokenVersion = (user.tokenVersion ?? 1) + 1;
      await manager.getRepository(User).save(user);
      await this.refreshTokenService.revokeAllForUser(
        user.id,
        RefreshTokenRevokeReason.PASSWORD_CHANGED,
        manager,
      );
    });

    return this.createSessionForUser(user, meta);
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

  private async verifyPasswordOrThrow(
    password: string,
    passwordHash: string | undefined,
  ) {
    const ok = await bcrypt.compare(
      password,
      passwordHash ?? DUMMY_PASSWORD_HASH,
    );
    if (!passwordHash || !ok) {
      throw new AppUnauthorizedException(
        'Invalid credentials',
        AppErrorCodes.INVALID_CREDENTIALS,
      );
    }
  }

  private async findStudentUser(schoolCode: string, admissionNumber: string) {
    const school = await this.dataSource
      .getRepository(School)
      .findOne({ where: { schoolCode, deletedAt: IsNull() } });
    if (!school) return null;

    const student = await this.dataSource.getRepository(Student).findOne({
      where: { schoolId: school.id, admissionNumber, deletedAt: IsNull() },
    });
    if (!student) return null;

    const profile = await this.dataSource
      .getRepository(StudentProfile)
      .findOne({
        where: {
          studentId: student.id,
          schoolId: school.id,
          deletedAt: IsNull(),
        },
      });
    if (!profile) return null;

    return this.dataSource.getRepository(User).findOne({
      where: { id: profile.userId, schoolId: school.id, deletedAt: IsNull() },
      relations: { roles: { permissions: true } },
    });
  }

  private assertUserActive(user: User) {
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
  }

  private async findActiveUserOrThrow(userId: string, schoolId: string) {
    const user = await this.dataSource.getRepository(User).findOne({
      where: { id: userId, schoolId, deletedAt: IsNull() },
      relations: { roles: { permissions: true } },
    });
    if (!user) throw new NotFoundException('User not found');

    this.assertUserActive(user);
    return user;
  }

  private async createSessionForUser(user: User, meta: ClientMeta) {
    // Validate school/role state before persisting a refresh token.
    const context = await this.buildUserContext(user);
    const refreshToken = await this.refreshTokenService.issue(user, meta);
    return this.buildSessionResponse(user, refreshToken, context);
  }

  private async buildSessionResponse(
    user: User,
    refreshToken: { token: string; expiresAt: Date },
    prebuiltContext?: Awaited<
      ReturnType<LoginSessionService['buildUserContext']>
    >,
  ) {
    const context = prebuiltContext ?? (await this.buildUserContext(user));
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
      accessTokenExpiresIn:
        this.config.get<number>('JWT_ACCESS_TOKEN_TTL_SECONDS') ?? 900,
      refreshToken: refreshToken.token,
      refreshTokenExpiresAt: refreshToken.expiresAt,
      user: context.user,
      onboarding,
    };
  }

  private async buildUserContext(user: User) {
    const schoolsRepo = this.dataSource.getRepository(School);
    const rolesRepo = this.dataSource.getRepository(Role);

    const school = await schoolsRepo.findOne({ where: { id: user.schoolId } });
    if (!school) {
      throw new AppUnauthorizedException(
        'School not found',
        AppErrorCodes.SCHOOL_NOT_ACTIVE,
      );
    }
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
      if (!fallbackRole) {
        throw new AppUnauthorizedException(
          'Role not found',
          AppErrorCodes.USER_NOT_ACTIVE,
        );
      }
      roles = [fallbackRole];
    }

    const permissions = [
      ...new Set(
        roles.flatMap((role) => role.permissions ?? []).map((p) => p.key),
      ),
    ];

    const [staffProfile, parentProfile, studentProfile] = await Promise.all([
      this.dataSource.getRepository(StaffProfile).findOne({
        where: { userId: user.id, deletedAt: IsNull() },
      }),
      this.dataSource.getRepository(ParentProfile).findOne({
        where: { userId: user.id, deletedAt: IsNull() },
        relations: { students: true },
      }),
      this.dataSource.getRepository(StudentProfile).findOne({
        where: { userId: user.id, deletedAt: IsNull() },
        relations: { student: true },
      }),
    ]);

    const profileType: AccountProfileType | null = staffProfile
      ? 'STAFF'
      : parentProfile
        ? 'PARENT'
        : studentProfile
          ? 'STUDENT'
          : null;
    const children = (parentProfile?.students ?? []).map((student) => ({
      id: student.id,
      firstName: student.firstName,
      lastName: student.lastName,
      admissionNumber: student.admissionNumber,
    }));
    const student = studentProfile?.student
      ? {
          id: studentProfile.student.id,
          firstName: studentProfile.student.firstName,
          lastName: studentProfile.student.lastName,
          admissionNumber: studentProfile.student.admissionNumber,
        }
      : null;

    return {
      user: {
        id: user.id,
        schoolId: user.schoolId,
        schoolCode: school.schoolCode,
        roleId: user.roleId,
        roleIds: roles.map((role) => role.id),
        roles: roles.map((role) => ({ id: role.id, name: role.name })),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        tokenVersion: user.tokenVersion ?? 1,
        mustChangePassword: user.mustChangePassword ?? false,
        permissions,
        profileType,
        children,
        student,
      },
    };
  }
}
