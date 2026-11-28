import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import { Section } from '../../academics/entities/section.entity';
import { SectionEnrollment } from '../../academics/entities/section-enrollment.entity';
import { Permission } from '../../roles/entities/permission.entity';
import { Role } from '../../roles/entities/role.entity';
import { RefreshTokenService } from '../../sessions/refresh-token.service';
import { StudentProfile } from '../../users/entities/student-profile.entity';
import { User } from '../../users/entities/user.entity';
import { Student } from '../entities/student.entity';
import { StudentAccountsService } from './student-accounts.service';

type RepoMock = Record<string, jest.Mock>;

describe('StudentAccountsService', () => {
  let service: StudentAccountsService;
  let repos: Map<unknown, RepoMock>;
  let refreshTokenService: { revokeAllForUser: jest.Mock };

  const student = {
    id: 'student-1',
    schoolId: 'school-1',
    firstName: 'Abebe',
    lastName: 'Kebede',
    admissionNumber: 'ADM-001',
    status: RecordStatus.ACTIVE,
  };

  const repo = (overrides: RepoMock = {}): RepoMock => ({
    findOne: jest.fn().mockResolvedValue(null),
    find: jest.fn().mockResolvedValue([]),
    save: jest.fn(async (value) => ({ id: 'generated-id', ...value })),
    create: jest.fn((value) => value),
    increment: jest.fn(),
    softDelete: jest.fn(),
    ...overrides,
  });

  beforeEach(() => {
    repos = new Map<unknown, RepoMock>([
      [Student, repo({ findOne: jest.fn().mockResolvedValue(student) })],
      [StudentProfile, repo()],
      [User, repo()],
      [
        Role,
        repo({
          findOne: jest
            .fn()
            .mockResolvedValue({ id: 'role-student', name: 'Student' }),
        }),
      ],
      [Permission, repo()],
      [Section, repo()],
      [SectionEnrollment, repo()],
    ]);
    const manager = { getRepository: (entity: unknown) => repos.get(entity) };
    const dataSource = {
      manager,
      getRepository: (entity: unknown) => repos.get(entity),
      transaction: jest.fn(async (work) => work(manager)),
    };
    refreshTokenService = { revokeAllForUser: jest.fn() };
    service = new StudentAccountsService(
      dataSource as unknown as DataSource,
      refreshTokenService as unknown as RefreshTokenService,
    );
  });

  it('creates an active account with a one-time temporary password', async () => {
    const result = await service.createAccount(
      'school-1',
      'admin-1',
      'student-1',
      {},
    );

    expect(result.temporaryPassword).toMatch(/^[A-Za-z2-9]{10}$/);
    const savedUser = repos.get(User)!.save.mock.calls[0][0];
    expect(savedUser).toMatchObject({
      schoolId: 'school-1',
      roleId: 'role-student',
      email: null,
      status: RecordStatus.ACTIVE,
      mustChangePassword: true,
      firstName: 'Abebe',
    });
    expect(
      await bcrypt.compare(result.temporaryPassword!, savedUser.passwordHash),
    ).toBe(true);
    expect(repos.get(StudentProfile)!.save).toHaveBeenCalledWith(
      expect.objectContaining({
        studentId: 'student-1',
        userId: 'generated-id',
      }),
    );
    expect(result.account).toMatchObject({
      admissionNumber: 'ADM-001',
      mustChangePassword: true,
    });
  });

  it('uses an admin-provided password and does not echo it back', async () => {
    const result = await service.createAccount(
      'school-1',
      'admin-1',
      'student-1',
      {
        password: 'Chosen-pass1',
        email: 'Abebe@School.ET ',
      },
    );

    expect(result.temporaryPassword).toBeNull();
    expect(repos.get(User)!.save.mock.calls[0][0].email).toBe(
      'abebe@school.et',
    );
  });

  it('refuses a second account for the same student', async () => {
    repos.get(StudentProfile)!.findOne.mockResolvedValue({ id: 'existing' });

    await expect(
      service.createAccount('school-1', 'admin-1', 'student-1', {}),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.STUDENT_ACCOUNT_EXISTS },
    });
    expect(repos.get(User)!.save).not.toHaveBeenCalled();
  });

  it('refuses an email that is already used', async () => {
    repos.get(User)!.findOne.mockResolvedValue({ id: 'other-user' });

    await expect(
      service.createAccount('school-1', 'admin-1', 'student-1', {
        email: 'taken@example.com',
      }),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.EMAIL_ALREADY_IN_USE },
    });
  });

  it('refuses suspended student records', async () => {
    repos.get(Student)!.findOne.mockResolvedValue({
      ...student,
      status: RecordStatus.SUSPENDED,
    });

    await expect(
      service.createAccount('school-1', 'admin-1', 'student-1', {}),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.STUDENT_NOT_ELIGIBLE },
    });
  });

  it('resets a password, forces a change and revokes sessions', async () => {
    const user = {
      id: 'user-1',
      status: RecordStatus.ACTIVE,
      tokenVersion: 1,
      mustChangePassword: false,
      passwordHash: 'old',
    };
    repos.get(StudentProfile)!.findOne.mockResolvedValue({ user });

    const result = await service.resetPassword(
      'school-1',
      'admin-1',
      'student-1',
    );

    expect(user.mustChangePassword).toBe(true);
    expect(user.tokenVersion).toBe(2);
    expect(
      await bcrypt.compare(result.temporaryPassword, user.passwordHash),
    ).toBe(true);
    expect(refreshTokenService.revokeAllForUser).toHaveBeenCalledWith(
      'user-1',
      'PASSWORD_CHANGED',
      expect.anything(),
    );
  });

  it('suspending an account revokes its sessions', async () => {
    const user = { id: 'user-1', status: RecordStatus.ACTIVE, tokenVersion: 1 };
    repos.get(StudentProfile)!.findOne.mockResolvedValue({ user });

    await service.updateStatus('school-1', 'admin-1', 'student-1', {
      status: RecordStatus.SUSPENDED,
    });

    expect(user.status).toBe(RecordStatus.SUSPENDED);
    expect(refreshTokenService.revokeAllForUser).toHaveBeenCalledWith(
      'user-1',
      'ACCOUNT_DISABLED',
      expect.anything(),
    );
  });

  it('bulk create requires exactly one of studentIds / sectionId', async () => {
    await expect(
      service.bulkCreate('school-1', 'admin-1', {}),
    ).rejects.toMatchObject({
      response: { code: AppErrorCodes.VALIDATION_ERROR },
    });
  });

  it('bulk create from a section skips students that already have accounts', async () => {
    repos.get(Section)!.findOne.mockResolvedValue({ id: 'section-1' });
    repos
      .get(SectionEnrollment)!
      .find.mockResolvedValue([
        { studentId: 'student-1' },
        { studentId: 'student-2' },
      ]);
    repos
      .get(StudentProfile)!
      .find.mockResolvedValue([{ studentId: 'student-2' }]);
    repos.get(Student)!.find.mockResolvedValue([student]);

    const result = await service.bulkCreate('school-1', 'admin-1', {
      sectionId: 'section-1',
    });

    expect(repos.get(Student)!.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ schoolId: 'school-1' }),
      }),
    );
    expect(result.summary).toEqual({ created: 1, skipped: 0 });
    expect(result.created[0].temporaryPassword).toHaveLength(10);
  });
});
