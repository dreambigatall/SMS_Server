import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { CreateInviteCodeDto } from './dto/create-invite-code.dto';
import { UpdateInviteCodeDto } from './dto/update-invite-code.dto';
import { DataSource, Repository } from 'typeorm';
import { InviteCode } from './entities/invite-code.entity';
import { Role } from '../roles/entities/role.entity';
import { Student } from '../students/entities/student.entity';
import { ProfileType } from '../../common/enums/profile-type.enum';

@Injectable()
export class InviteCodesService {
  constructor(
    @InjectRepository(InviteCode)
    private readonly inviteCodesRepo: Repository<InviteCode>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async generate(
    schoolId: string,
    createdById: string | undefined,
    dto: CreateInviteCodeDto,
  ) {
    if (dto.profileType === ProfileType.PARENT && !dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId is required when profileType is PARENT',
      );
    }
    if (dto.profileType === ProfileType.STAFF && dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId must not be set when profileType is STAFF',
      );
    }

    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException('expiresAt must be a valid date');
    }

    return await this.dataSource.transaction(async (manager) => {
      const rolesRepo = manager.getRepository(Role);
      const studentsRepo = manager.getRepository(Student);
      const inviteCodesRepo = manager.getRepository(InviteCode);

      const role = await rolesRepo.findOne({
        where: { id: dto.roleId, schoolId },
      });
      if (!role) throw new NotFoundException('Role not found for this school');

      if (dto.profileType === ProfileType.PARENT) {
        const student = await studentsRepo.findOne({
          where: { id: dto.linkedStudentId!, schoolId },
        });
        if (!student) {
          throw new NotFoundException(
            'Linked student not found for this school',
          );
        }
      }

      const code = await this.generateUniqueCode(inviteCodesRepo);

      const entity = inviteCodesRepo.create({
        schoolId,
        roleId: role.id,
        code,
        profileType: dto.profileType,
        linkedStudentId: dto.linkedStudentId ?? null,
        maxUses: dto.maxUses ?? 1,
        usesCount: 0,
        expiresAt,
        createdById: createdById ?? null,
      });

      try {
        return await inviteCodesRepo.save(entity);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException('Invite code collision, try again');
        }
        throw err;
      }
    });
  }

  async findAll(schoolId: string) {
    return await this.inviteCodesRepo.find({
      where: { schoolId },
      relations: { role: true, linkedStudent: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(schoolId: string, id: string) {
    const inviteCode = await this.inviteCodesRepo.findOne({
      where: { id, schoolId },
      relations: { role: true, linkedStudent: true },
    });
    if (!inviteCode) throw new NotFoundException('Invite code not found');
    return inviteCode;
  }

  async update(schoolId: string, id: string, dto: UpdateInviteCodeDto) {
    if (dto.profileType === ProfileType.PARENT && !dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId is required when profileType is PARENT',
      );
    }
    if (dto.profileType === ProfileType.STAFF && dto.linkedStudentId) {
      throw new BadRequestException(
        'linkedStudentId must not be set when profileType is STAFF',
      );
    }

    return await this.dataSource.transaction(async (manager) => {
      const inviteCodesRepo = manager.getRepository(InviteCode);
      const rolesRepo = manager.getRepository(Role);
      const studentsRepo = manager.getRepository(Student);

      const inviteCode = await inviteCodesRepo.findOne({
        where: { id, schoolId },
      });
      if (!inviteCode) throw new NotFoundException('Invite code not found');

      if (dto.roleId) {
        const role = await rolesRepo.findOne({
          where: { id: dto.roleId, schoolId },
        });
        if (!role) throw new NotFoundException('Role not found for this school');
        inviteCode.roleId = role.id;
      }

      const nextProfileType = dto.profileType ?? inviteCode.profileType;
      const nextLinkedStudentId =
        dto.linkedStudentId !== undefined
          ? dto.linkedStudentId
          : inviteCode.linkedStudentId;

      if (nextProfileType === ProfileType.PARENT) {
        if (!nextLinkedStudentId) {
          throw new BadRequestException(
            'linkedStudentId is required when profileType is PARENT',
          );
        }
        const student = await studentsRepo.findOne({
          where: { id: nextLinkedStudentId, schoolId },
        });
        if (!student) {
          throw new NotFoundException('Linked student not found for this school');
        }
      }

      if (nextProfileType === ProfileType.STAFF && nextLinkedStudentId) {
        throw new BadRequestException(
          'linkedStudentId must not be set when profileType is STAFF',
        );
      }

      if (dto.profileType) {
        inviteCode.profileType = dto.profileType;
      }
      if (dto.linkedStudentId !== undefined) {
        inviteCode.linkedStudentId = dto.linkedStudentId ?? null;
      }
      if (dto.maxUses !== undefined) {
        if (dto.maxUses < inviteCode.usesCount) {
          throw new BadRequestException(
            'maxUses cannot be lower than current usesCount',
          );
        }
        inviteCode.maxUses = dto.maxUses;
      }
      if (dto.expiresAt !== undefined) {
        const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
        if (expiresAt && Number.isNaN(expiresAt.getTime())) {
          throw new BadRequestException('expiresAt must be a valid date');
        }
        inviteCode.expiresAt = expiresAt;
      }

      return await inviteCodesRepo.save(inviteCode);
    });
  }

  async remove(schoolId: string, id: string) {
    const result = await this.inviteCodesRepo.delete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Invite code not found');
    return { deleted: true };
  }

  private async generateUniqueCode(inviteCodesRepo: Repository<InviteCode>) {
    // Simple collision-resistant code: INV-<6 chars>
    // (We still rely on DB unique constraint as final authority.)
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = `INV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const existing = await inviteCodesRepo.findOne({
        where: { code: candidate },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException('Failed to generate unique invite code');
  }
}
