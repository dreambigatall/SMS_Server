import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource, EntityManager, In, IsNull } from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';
import {
  AppBadRequestException,
  AppConflictException,
  AppNotFoundException,
} from '../../../common/errors/app-exceptions';
import { assertValidStatusTransition } from '../../../common/status/status-transition';
import { SectionEnrollment } from '../../academics/entities/section-enrollment.entity';
import { Section } from '../../academics/entities/section.entity';
import { Permission } from '../../roles/entities/permission.entity';
import { Role } from '../../roles/entities/role.entity';
import { PermissionKeys } from '../../roles/permission-keys';
import { RefreshTokenRevokeReason } from '../../sessions/entities/refresh-token.entity';
import { RefreshTokenService } from '../../sessions/refresh-token.service';
import { StudentProfile } from '../../users/entities/student-profile.entity';
import { User } from '../../users/entities/user.entity';
import {
  BulkCreateStudentAccountsDto,
  CreateStudentAccountDto,
  STUDENT_ACCOUNT_BULK_LIMIT,
  UpdateStudentAccountStatusDto,
} from '../dto/student-account.dto';
import { Student } from '../entities/student.entity';
import { generateTemporaryPassword } from './temporary-password';

const BCRYPT_ROUNDS = 10;
const STUDENT_ROLE_NAME = 'Student';
const INELIGIBLE_STUDENT_STATUSES = [
  RecordStatus.SUSPENDED,
  RecordStatus.REVOKED,
];

type AccountSummary = {
  userId: string;
  studentId: string;
  admissionNumber: string;
  email: string | null;
  status: RecordStatus;
  mustChangePassword: boolean;
  createdAt: Date;
};

@Injectable()
export class StudentAccountsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly refreshTokenService: RefreshTokenService,
  ) {}

  async getAccount(schoolId: string, studentId: string) {
    const student = await this.findStudentOrThrow(schoolId, studentId);
    const profile = await this.findProfile(this.dataSource.manager, student.id);
    if (!profile) {
      throw new AppNotFoundException(
        'This student does not have a login account yet',
        AppErrorCodes.STUDENT_ACCOUNT_NOT_FOUND,
      );
    }
    return this.toSummary(profile.user, student);
  }

  /**
   * Creates a login for one student. The temporary password (if generated)
   * is returned exactly once and never stored in plain text.
   */
  async createAccount(
    schoolId: string,
    actorUserId: string,
    studentId: string,
    dto: CreateStudentAccountDto,
  ) {
    const student = await this.findStudentOrThrow(schoolId, studentId);
    return this.dataSource.transaction((manager) =>
      this.createAccountInTx(manager, schoolId, actorUserId, student, dto),
    );
  }

  async bulkCreate(
    schoolId: string,
    actorUserId: string,
    dto: BulkCreateStudentAccountsDto,
  ) {
    const studentIds = await this.resolveBulkStudentIds(schoolId, dto);
    const students = await this.dataSource.getRepository(Student).find({
      where: { id: In(studentIds), schoolId, deletedAt: IsNull() },
      order: { admissionNumber: 'ASC' },
    });
    const foundIds = new Set(students.map((s) => s.id));

    const created: Array<AccountSummary & { temporaryPassword: string }> = [];
    const skipped: Array<{ studentId: string; reason: string }> = studentIds
      .filter((id) => !foundIds.has(id))
      .map((id) => ({ studentId: id, reason: 'STUDENT_NOT_FOUND' }));

    // One transaction per student so a single failure doesn't undo the batch.
    for (const student of students) {
      try {
        const result = await this.dataSource.transaction((manager) =>
          this.createAccountInTx(manager, schoolId, actorUserId, student, {}),
        );
        created.push({
          ...result.account,
          temporaryPassword: result.temporaryPassword!,
        });
      } catch (err: unknown) {
        const code =
          err &&
          typeof err === 'object' &&
          'response' in err &&
          (err as { response?: { code?: string } }).response?.code;
        skipped.push({
          studentId: student.id,
          reason: typeof code === 'string' ? code : 'FAILED',
        });
      }
    }

    return {
      created,
      skipped,
      summary: { created: created.length, skipped: skipped.length },
    };
  }

  async resetPassword(
    schoolId: string,
    actorUserId: string,
    studentId: string,
  ) {
    const student = await this.findStudentOrThrow(schoolId, studentId);
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS);

    const account = await this.dataSource.transaction(async (manager) => {
      const user = await this.findAccountUserOrThrow(manager, student.id);
      user.passwordHash = passwordHash;
      user.mustChangePassword = true;
      user.tokenVersion = (user.tokenVersion ?? 1) + 1;
      user.updatedById = actorUserId;
      await manager.getRepository(User).save(user);
      await this.refreshTokenService.revokeAllForUser(
        user.id,
        RefreshTokenRevokeReason.PASSWORD_CHANGED,
        manager,
      );
      return this.toSummary(user, student);
    });

    return { account, temporaryPassword };
  }

  async updateStatus(
    schoolId: string,
    actorUserId: string,
    studentId: string,
    dto: UpdateStudentAccountStatusDto,
  ) {
    const student = await this.findStudentOrThrow(schoolId, studentId);

    return this.dataSource.transaction(async (manager) => {
      const user = await this.findAccountUserOrThrow(manager, student.id);
      assertValidStatusTransition(user.status, dto.status, 'student account');
      user.status = dto.status;
      user.tokenVersion = (user.tokenVersion ?? 1) + 1;
      user.updatedById = actorUserId;
      await manager.getRepository(User).save(user);
      if (dto.status !== RecordStatus.ACTIVE) {
        await this.refreshTokenService.revokeAllForUser(
          user.id,
          RefreshTokenRevokeReason.ACCOUNT_DISABLED,
          manager,
        );
      }
      return this.toSummary(user, student);
    });
  }

  /** Called when a student record is deleted: removes its login as well. */
  async removeForDeletedStudent(
    schoolId: string,
    studentId: string,
    manager: EntityManager = this.dataSource.manager,
  ) {
    const profile = await this.findProfile(manager, studentId);
    if (!profile || profile.schoolId !== schoolId) return;

    await manager
      .getRepository(User)
      .increment({ id: profile.userId }, 'tokenVersion', 1);
    await manager.getRepository(User).softDelete({ id: profile.userId });
    await manager.getRepository(StudentProfile).softDelete({ id: profile.id });
    await this.refreshTokenService.revokeAllForUser(
      profile.userId,
      RefreshTokenRevokeReason.ACCOUNT_DELETED,
      manager,
    );
  }

  private async createAccountInTx(
    manager: EntityManager,
    schoolId: string,
    actorUserId: string,
    student: Student,
    dto: CreateStudentAccountDto,
  ) {
    if (INELIGIBLE_STUDENT_STATUSES.includes(student.status)) {
      throw new AppBadRequestException(
        'Student record is not eligible for a login account',
        AppErrorCodes.STUDENT_NOT_ELIGIBLE,
        { status: student.status },
      );
    }

    if (await this.findProfile(manager, student.id)) {
      throw new AppConflictException(
        'This student already has a login account',
        AppErrorCodes.STUDENT_ACCOUNT_EXISTS,
      );
    }

    const email = dto.email?.trim().toLowerCase() || null;
    if (email) {
      // The unique constraint also covers soft-deleted users.
      const taken = await manager
        .getRepository(User)
        .findOne({ where: { email }, withDeleted: true, select: ['id'] });
      if (taken) {
        throw new AppConflictException(
          'Email is already in use',
          AppErrorCodes.EMAIL_ALREADY_IN_USE,
        );
      }
    }

    const role = await this.findOrCreateStudentRole(manager, schoolId);
    const temporaryPassword = dto.password ? null : generateTemporaryPassword();
    const passwordHash = await bcrypt.hash(
      dto.password ?? temporaryPassword!,
      BCRYPT_ROUNDS,
    );

    const usersRepo = manager.getRepository(User);
    const user = await usersRepo.save(
      usersRepo.create({
        schoolId,
        roleId: role.id,
        roles: [role],
        email,
        passwordHash,
        firstName: student.firstName,
        lastName: student.lastName,
        status: RecordStatus.ACTIVE,
        mustChangePassword: dto.mustChangePassword ?? true,
        createdById: actorUserId,
      }),
    );

    const profilesRepo = manager.getRepository(StudentProfile);
    await profilesRepo.save(
      profilesRepo.create({
        schoolId,
        userId: user.id,
        studentId: student.id,
        status: RecordStatus.ACTIVE,
        createdById: actorUserId,
      }),
    );

    return {
      account: this.toSummary(user, student),
      temporaryPassword,
    };
  }

  private async resolveBulkStudentIds(
    schoolId: string,
    dto: BulkCreateStudentAccountsDto,
  ): Promise<string[]> {
    if (!!dto.studentIds?.length === !!dto.sectionId) {
      throw new AppBadRequestException(
        'Provide either studentIds or sectionId',
        AppErrorCodes.VALIDATION_ERROR,
      );
    }
    if (dto.studentIds) return [...new Set(dto.studentIds)];

    const section = await this.dataSource.getRepository(Section).findOne({
      where: { id: dto.sectionId, schoolId, deletedAt: IsNull() },
    });
    if (!section) throw new NotFoundException('Section not found');

    const enrollments = await this.dataSource
      .getRepository(SectionEnrollment)
      .find({
        where: { sectionId: section.id, schoolId, deletedAt: IsNull() },
        select: ['studentId'],
      });
    const ids = [...new Set(enrollments.map((e) => e.studentId))];

    // Students who already have accounts are skipped, not errors.
    const existing = ids.length
      ? await this.dataSource.getRepository(StudentProfile).find({
          where: { studentId: In(ids), deletedAt: IsNull() },
          select: ['studentId'],
        })
      : [];
    const withAccount = new Set(existing.map((p) => p.studentId));
    const pending = ids.filter((id) => !withAccount.has(id));

    if (pending.length > STUDENT_ACCOUNT_BULK_LIMIT) {
      throw new AppBadRequestException(
        `At most ${STUDENT_ACCOUNT_BULK_LIMIT} accounts can be created per request`,
        AppErrorCodes.VALIDATION_ERROR,
        { pending: pending.length, limit: STUDENT_ACCOUNT_BULK_LIMIT },
      );
    }
    return pending;
  }

  private async findOrCreateStudentRole(
    manager: EntityManager,
    schoolId: string,
  ) {
    const rolesRepo = manager.getRepository(Role);
    const existing = await rolesRepo.findOne({
      where: { schoolId, name: STUDENT_ROLE_NAME, deletedAt: IsNull() },
    });
    if (existing) return existing;

    // Schools created before the Student template existed and missed the
    // migration (e.g. restored backups) still get a working role.
    const permissions = await manager.getRepository(Permission).find({
      where: {
        key: In([
          PermissionKeys.VIEW_STUDENT_PORTAL,
          PermissionKeys.TAKE_ONLINE_EXAMS,
        ]),
      },
    });
    return rolesRepo.save(
      rolesRepo.create({
        schoolId,
        name: STUDENT_ROLE_NAME,
        description: 'Student portal access for the signed-in student',
        isSystemRole: true,
        status: RecordStatus.ACTIVE,
        permissions,
      }),
    );
  }

  private async findStudentOrThrow(schoolId: string, studentId: string) {
    const student = await this.dataSource.getRepository(Student).findOne({
      where: { id: studentId, schoolId, deletedAt: IsNull() },
    });
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  private findProfile(manager: EntityManager, studentId: string) {
    return manager.getRepository(StudentProfile).findOne({
      where: { studentId, deletedAt: IsNull() },
      relations: { user: true },
    });
  }

  private async findAccountUserOrThrow(
    manager: EntityManager,
    studentId: string,
  ) {
    const profile = await this.findProfile(manager, studentId);
    if (!profile?.user || profile.user.deletedAt) {
      throw new AppNotFoundException(
        'This student does not have a login account yet',
        AppErrorCodes.STUDENT_ACCOUNT_NOT_FOUND,
      );
    }
    return profile.user;
  }

  private toSummary(user: User, student: Student): AccountSummary {
    return {
      userId: user.id,
      studentId: student.id,
      admissionNumber: student.admissionNumber,
      email: user.email,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      createdAt: user.createdAt,
    };
  }
}
