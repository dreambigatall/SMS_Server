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

  findAll() {
    return `This action returns all inviteCodes`;
  }

  findOne(id: number) {
    return `This action returns a #${id} inviteCode`;
  }

  update(id: number, updateInviteCodeDto: UpdateInviteCodeDto) {
    return {
      message: `This action updates a #${id} inviteCode`,
      data: updateInviteCodeDto,
    };
  }

  remove(id: number) {
    return `This action removes a #${id} inviteCode`;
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
