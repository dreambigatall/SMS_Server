import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import { LoginSessionService } from './login-session.service';
import { AcademicContextService } from '../../academics/academic-context/academic-context.service';
import { RefreshTokenService } from '../../sessions/refresh-token.service';
import { User } from '../../users/entities/user.entity';
import { School } from '../../schools/entities/school.entity';
import { Role } from '../../roles/entities/role.entity';
import { StaffProfile } from '../../users/entities/staff-profile.entity';
import { ParentProfile } from '../../users/entities/parent-profile.entity';
import { StudentProfile } from '../../users/entities/student-profile.entity';
import { Student } from '../../students/entities/student.entity';

type RepoMock = Record<string, jest.Mock>;

describe('LoginSessionService', () => {
  let service: LoginSessionService;
  let repos: Map<unknown, RepoMock>;
  let dataSource: { getRepository: jest.Mock; transaction: jest.Mock };
  let jwtService: { signAsync: jest.Mock };
  let refreshTokenService: {
    issue: jest.Mock;
    rotate: jest.Mock;
    revokeAllForUser: jest.Mock;
    revokeSessionByToken: jest.Mock;
  };

  const activeUser = () => ({
    id: 'user-1',
    schoolId: 'school-1',
    roleId: 'role-1',
    status: RecordStatus.ACTIVE,
    tokenVersion: 3,
    mustChangePassword: false,
    passwordHash: bcrypt.hashSync('correct-pass1', 4),
    roles: [
      {
        id: 'role-2',
        name: 'Teacher',
        permissions: [{ key: 'view_students' }],
      },
    ],
    email: 'user@example.com',
    firstName: 'Test',
    lastName: 'User',
  });

  const repo = (overrides: RepoMock = {}): RepoMock => ({
    findOne: jest.fn().mockResolvedValue(null),
    save: jest.fn(async (value) => value),
    increment: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    repos = new Map<unknown, RepoMock>([
      [User, repo()],
      [
        School,
        repo({
          findOne: jest.fn().mockResolvedValue({
            id: 'school-1',
            schoolCode: 'SCH1',
            status: RecordStatus.ACTIVE,
          }),
        }),
      ],
      [Role, repo()],
      [StaffProfile, repo()],
      [ParentProfile, repo()],
      [StudentProfile, repo()],
      [Student, repo()],
    ]);
    dataSource = {
      getRepository: jest.fn((entity) => repos.get(entity)),
      transaction: jest.fn(async (work) =>
        work({ getRepository: (entity: unknown) => repos.get(entity) }),
      ),
    };
    jwtService = { signAsync: jest.fn().mockResolvedValue('access-token') };
    refreshTokenService = {
      issue: jest.fn().mockResolvedValue({
        token: 'refresh-token',
        expiresAt: new Date('2030-01-01'),
      }),
      rotate: jest.fn(),
      revokeAllForUser: jest.fn(),
      revokeSessionByToken: jest.fn(),
    };
    const academicContextService = {
      onboardingSummary: jest.fn().mockResolvedValue({
        showWizard: true,
        complete: false,
        nextStep: 'academic_year',
      }),
    };
    service = new LoginSessionService(
      dataSource as unknown as DataSource,
      jwtService as unknown as JwtService,
      academicContextService as unknown as AcademicContextService,
      refreshTokenService as unknown as RefreshTokenService,
      { get: jest.fn().mockReturnValue(900) } as unknown as ConfigService,
    );
  });

  it('rejects unknown emails with INVALID_CREDENTIALS and still runs bcrypt', async () => {
    // Namespace imports are frozen; spy on the CommonJS module object instead.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const bcryptModule = require('bcryptjs') as typeof bcrypt;
    const compareSpy = jest.spyOn(bcryptModule, 'compare');

    await expect(
      service.login({ email: 'missing@example.com', password: 'password123' }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.INVALID_CREDENTIALS },
    });
    expect(compareSpy).toHaveBeenCalled();
    expect(refreshTokenService.issue).not.toHaveBeenCalled();
    compareSpy.mockRestore();
  });

  it('rejects a wrong password', async () => {
    repos.get(User)!.findOne.mockResolvedValue(activeUser());

    await expect(
      service.login({ email: 'user@example.com', password: 'wrong-pass1' }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.INVALID_CREDENTIALS },
    });
  });

  it('rejects login when the school is not active', async () => {
    repos.get(User)!.findOne.mockResolvedValue(activeUser());
    repos.get(School)!.findOne.mockResolvedValue({
      id: 'school-1',
      status: RecordStatus.PENDING,
    });

    await expect(
      service.login({ email: 'user@example.com', password: 'correct-pass1' }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.SCHOOL_PENDING_PLATFORM_APPROVAL },
    });
    expect(refreshTokenService.issue).not.toHaveBeenCalled();
  });

  it('returns an access + refresh token pair on login', async () => {
    repos.get(User)!.findOne.mockResolvedValue(activeUser());

    await expect(
      service.login(
        { email: 'user@example.com', password: 'correct-pass1' },
        { ip: '1.2.3.4' },
      ),
    ).resolves.toMatchObject({
      accessToken: 'access-token',
      accessTokenExpiresIn: 900,
      refreshToken: 'refresh-token',
      user: { id: 'user-1', permissions: ['view_students'] },
    });
    expect(jwtService.signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ sub: 'user-1', tokenVersion: 3 }),
    );
    expect(refreshTokenService.issue).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'user-1' }),
      { ip: '1.2.3.4' },
    );
  });

  it('refreshes by rotating the refresh token and reloading roles', async () => {
    refreshTokenService.rotate.mockResolvedValue({
      kind: 'ok',
      userId: 'user-1',
      schoolId: 'school-1',
      refreshToken: { token: 'rotated', expiresAt: new Date('2030-01-01') },
    });
    repos.get(User)!.findOne.mockResolvedValue(activeUser());

    await expect(service.refresh('old-refresh')).resolves.toMatchObject({
      accessToken: 'access-token',
      refreshToken: 'rotated',
      user: { id: 'user-1', roleIds: ['role-2'] },
      onboarding: { nextStep: 'academic_year' },
    });
    expect(refreshTokenService.rotate).toHaveBeenCalledWith('old-refresh', {});
  });

  it('does not refresh a suspended user', async () => {
    refreshTokenService.rotate.mockResolvedValue({
      kind: 'ok',
      userId: 'user-1',
      schoolId: 'school-1',
      refreshToken: { token: 'rotated', expiresAt: new Date() },
    });
    repos.get(User)!.findOne.mockResolvedValue({
      ...activeUser(),
      status: RecordStatus.SUSPENDED,
    });

    await expect(service.refresh('old-refresh')).rejects.toMatchObject({
      response: { code: AppErrorCodes.USER_NOT_ACTIVE },
    });
  });

  it('student login resolves the account through school code + admission number', async () => {
    repos.get(School)!.findOne.mockResolvedValue({
      id: 'school-1',
      schoolCode: 'SCH1',
      status: RecordStatus.ACTIVE,
    });
    repos.get(Student)!.findOne.mockResolvedValue({ id: 'student-1' });
    repos
      .get(StudentProfile)!
      .findOne.mockResolvedValueOnce({ userId: 'user-1' })
      .mockResolvedValueOnce({
        student: {
          id: 'student-1',
          firstName: 'Abebe',
          lastName: 'K',
          admissionNumber: 'ADM-1',
        },
      });
    repos.get(User)!.findOne.mockResolvedValue({
      ...activeUser(),
      roles: [
        {
          id: 'role-s',
          name: 'Student',
          permissions: [{ key: 'view_student_portal' }],
        },
      ],
    });

    await expect(
      service.studentLogin({
        schoolCode: 'SCH1',
        admissionNumber: 'ADM-1',
        password: 'correct-pass1',
      }),
    ).resolves.toMatchObject({
      user: {
        profileType: 'STUDENT',
        student: { id: 'student-1', admissionNumber: 'ADM-1' },
        permissions: ['view_student_portal'],
      },
    });
  });

  it('student login with an unknown admission number is INVALID_CREDENTIALS', async () => {
    await expect(
      service.studentLogin({
        schoolCode: 'SCH1',
        admissionNumber: 'nope',
        password: 'whatever1',
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.INVALID_CREDENTIALS },
    });
  });

  it('change password rejects a wrong current password', async () => {
    repos.get(User)!.findOne.mockResolvedValue(activeUser());

    await expect(
      service.changePassword('user-1', 'school-1', {
        currentPassword: 'wrong-pass1',
        newPassword: 'brand-new-pass2',
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.INVALID_CURRENT_PASSWORD },
    });
    expect(refreshTokenService.revokeAllForUser).not.toHaveBeenCalled();
  });

  it('change password bumps tokenVersion, clears mustChangePassword and revokes sessions', async () => {
    const user = { ...activeUser(), mustChangePassword: true };
    repos.get(User)!.findOne.mockResolvedValue(user);

    await service.changePassword('user-1', 'school-1', {
      currentPassword: 'correct-pass1',
      newPassword: 'brand-new-pass2',
    });

    expect(user.tokenVersion).toBe(4);
    expect(user.mustChangePassword).toBe(false);
    expect(await bcrypt.compare('brand-new-pass2', user.passwordHash)).toBe(
      true,
    );
    expect(refreshTokenService.revokeAllForUser).toHaveBeenCalledWith(
      'user-1',
      'PASSWORD_CHANGED',
      expect.anything(),
    );
    expect(refreshTokenService.issue).toHaveBeenCalled();
  });
});
