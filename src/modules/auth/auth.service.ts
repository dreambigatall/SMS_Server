import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { JwtService } from '@nestjs/jwt';
import { RegisterWithCodeDto } from './dto/register-with-code.dto';
import { LoginDto } from './dto/login.dto';
import { InviteCode } from '../invite-codes/entities/invite-code.entity';
import { User } from '../users/entities/user.entity';
import { StaffProfile } from '../users/entities/staff-profile.entity';
import { ParentProfile } from '../users/entities/parent-profile.entity';
import { ProfileType } from '../../common/enums/profile-type.enum';
import { Student } from '../students/entities/student.entity';
import { Role } from '../roles/entities/role.entity';
import { School } from '../schools/entities/school.entity';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { JwtPayload } from './types/jwt-payload';

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
  ) {}

  async login(dto: LoginDto) {
    const usersRepo = this.dataSource.getRepository(User);
    const schoolsRepo = this.dataSource.getRepository(School);
    const rolesRepo = this.dataSource.getRepository(Role);

    const user = await usersRepo.findOne({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    if (user.status !== RecordStatus.ACTIVE) {
      throw new UnauthorizedException('Waiting for approval');
    }

    const school = await schoolsRepo.findOne({ where: { id: user.schoolId } });
    if (!school) throw new UnauthorizedException('School not found');
    if (school.status !== RecordStatus.ACTIVE) {
      throw new UnauthorizedException('Waiting for platform approval');
    }

    const role = await rolesRepo.findOne({
      where: { id: user.roleId },
      relations: { permissions: true },
    });
    if (!role) throw new UnauthorizedException('Role not found');

    const permissions = (role.permissions ?? []).map((p) => p.key);

    const payload: JwtPayload = {
      sub: user.id,
      schoolId: user.schoolId,
      permissions,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        schoolId: user.schoolId,
        roleId: user.roleId,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        permissions,
      },
    };
  }

  async registerWithCode(dto: RegisterWithCodeDto) {
    return await this.dataSource.transaction(async (manager) => {
      const inviteCodesRepo = manager.getRepository(InviteCode);
      const usersRepo = manager.getRepository(User);
      const staffProfilesRepo = manager.getRepository(StaffProfile);
      const parentProfilesRepo = manager.getRepository(ParentProfile);
      const studentsRepo = manager.getRepository(Student);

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

      const user = usersRepo.create({
        schoolId: invite.schoolId,
        roleId: invite.roleId,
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
