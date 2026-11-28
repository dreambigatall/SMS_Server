import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { RegisterWithCodeDto } from '../dto/register-with-code.dto';
import { InviteCode } from '../../invite-codes/entities/invite-code.entity';
import { User } from '../../users/entities/user.entity';
import { StaffProfile } from '../../users/entities/staff-profile.entity';
import { ParentProfile } from '../../users/entities/parent-profile.entity';
import { ProfileType } from '../../../common/enums/profile-type.enum';
import { Student } from '../../students/entities/student.entity';
import { Role } from '../../roles/entities/role.entity';

@Injectable()
export class InviteRegistrationService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async registerWithCode(dto: RegisterWithCodeDto) {
    return await this.dataSource.transaction(async (manager) => {
      const inviteCodesRepo = manager.getRepository(InviteCode);
      const usersRepo = manager.getRepository(User);
      const staffProfilesRepo = manager.getRepository(StaffProfile);
      const parentProfilesRepo = manager.getRepository(ParentProfile);
      const studentsRepo = manager.getRepository(Student);
      const rolesRepo = manager.getRepository(Role);

      const invite = await inviteCodesRepo.findOne({
        where: { code: dto.inviteCode },
        lock: { mode: 'pessimistic_write' },
      });
      if (!invite) throw new NotFoundException('Invite code not found');

      if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) {
        throw new BadRequestException('Invite code is expired');
      }

      if (invite.usesCount >= invite.maxUses) {
        throw new BadRequestException('Invite code has already been used');
      }

      if (
        invite.profileType === ProfileType.PARENT &&
        !invite.linkedStudentId
      ) {
        throw new BadRequestException(
          'Invite code is missing linkedStudentId for PARENT registration',
        );
      }

      const passwordHash = await bcrypt.hash(dto.password, 10);
      let roles = await rolesRepo
        .createQueryBuilder('role')
        .innerJoin('invite_code_roles', 'icr', 'icr."roleId" = role.id')
        .where('icr."inviteCodeId" = :inviteCodeId', {
          inviteCodeId: invite.id,
        })
        .andWhere('role.schoolId = :schoolId', { schoolId: invite.schoolId })
        .getMany();
      if (!roles.length) {
        const fallbackRole = await rolesRepo.findOne({
          where: { id: invite.roleId, schoolId: invite.schoolId },
        });
        if (!fallbackRole) {
          throw new NotFoundException('Invite role not found for this school');
        }
        roles = [fallbackRole];
      }

      if (invite.profileType === ProfileType.PARENT) {
        const parentRole = await rolesRepo.findOne({
          where: { schoolId: invite.schoolId, name: 'Parent' },
        });
        if (parentRole && !roles.some((role) => role.id === parentRole.id)) {
          roles.push(parentRole);
        }
      }

      const user = usersRepo.create({
        schoolId: invite.schoolId,
        roleId: roles[0].id,
        roles,
        email: dto.email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        phoneNumber: dto.phoneNumber ?? null,
      });

      let savedUser: User;
      try {
        savedUser = await usersRepo.save(user);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException('Email already exists');
        }
        throw err;
      }

      if (invite.profileType === ProfileType.STAFF) {
        const profile = staffProfilesRepo.create({ userId: savedUser.id });
        await staffProfilesRepo.save(profile);
      }

      if (invite.profileType === ProfileType.PARENT) {
        const student = await studentsRepo.findOne({
          where: { id: invite.linkedStudentId!, schoolId: invite.schoolId },
        });
        if (!student) {
          throw new NotFoundException(
            'Linked student not found for this school',
          );
        }

        const parentProfile = parentProfilesRepo.create({
          userId: savedUser.id,
          students: [student],
        });
        await parentProfilesRepo.save(parentProfile);
      }

      invite.usesCount += 1;
      await inviteCodesRepo.save(invite);

      return {
        user: {
          id: savedUser.id,
          status: savedUser.status,
          schoolId: savedUser.schoolId,
          roleId: savedUser.roleId,
          roleIds: roles.map((role) => role.id),
          email: savedUser.email,
          firstName: savedUser.firstName,
          lastName: savedUser.lastName,
          phoneNumber: savedUser.phoneNumber,
          createdAt: savedUser.createdAt,
        },
        inviteCode: {
          code: invite.code,
          profileType: invite.profileType,
          maxUses: invite.maxUses,
          usesCount: invite.usesCount,
          expiresAt: invite.expiresAt,
        },
      };
    });
  }
}
