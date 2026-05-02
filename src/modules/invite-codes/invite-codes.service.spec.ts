import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { InviteCodesService } from './invite-codes.service';
import { InviteCode } from './entities/invite-code.entity';
import { ProfileType } from '../../common/enums/profile-type.enum';

type InviteCodeRepoMock = Partial<Record<keyof Repository<InviteCode>, jest.Mock>>;

describe('InviteCodesService', () => {
  let service: InviteCodesService;
  let inviteCodesRepo: InviteCodeRepoMock;
  let dataSource: { transaction: jest.Mock };

  beforeEach(() => {
    inviteCodesRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      delete: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn(),
    };

    service = new InviteCodesService(
      inviteCodesRepo as Repository<InviteCode>,
      dataSource as unknown as DataSource,
    );
  });

  it('scopes invite-code list queries by school', async () => {
    inviteCodesRepo.find!.mockResolvedValue([]);

    await service.findAll('school-1');

    expect(inviteCodesRepo.find).toHaveBeenCalledWith({
      where: { schoolId: 'school-1' },
      relations: { role: true, linkedStudent: true },
      order: { createdAt: 'DESC' },
    });
  });

  it('rejects reads outside the current school scope', async () => {
    inviteCodesRepo.findOne!.mockResolvedValue(null);

    await expect(service.findOne('school-1', 'invite-1')).rejects.toThrow(
      new NotFoundException('Invite code not found'),
    );
    expect(inviteCodesRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'invite-1', schoolId: 'school-1' },
      relations: { role: true, linkedStudent: true },
    });
  });

  it('rejects parent invite updates when linkedStudentId is missing', async () => {
    await expect(
      service.update('school-1', 'invite-1', {
        profileType: ProfileType.PARENT,
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'linkedStudentId is required when profileType is PARENT',
      ),
    );
  });

  it('rejects staff invite updates when linkedStudentId is supplied', async () => {
    await expect(
      service.update('school-1', 'invite-1', {
        profileType: ProfileType.STAFF,
        linkedStudentId: 'student-1',
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'linkedStudentId must not be set when profileType is STAFF',
      ),
    );
  });

  it('rejects maxUses changes below current usesCount', async () => {
    const inviteCode = {
      id: 'invite-1',
      schoolId: 'school-1',
      profileType: ProfileType.STAFF,
      linkedStudentId: null,
      usesCount: 2,
      maxUses: 3,
    };
    const manager = {
      getRepository: jest
        .fn()
        .mockReturnValueOnce({
          findOne: jest.fn().mockResolvedValue(inviteCode),
          save: jest.fn(),
        })
        .mockReturnValueOnce({})
        .mockReturnValueOnce({}),
    };
    dataSource.transaction.mockImplementation(async (cb) => cb(manager));

    await expect(
      service.update('school-1', 'invite-1', { maxUses: 1 }),
    ).rejects.toThrow(
      new BadRequestException(
        'maxUses cannot be lower than current usesCount',
      ),
    );
  });

  it('scopes delete operations by school', async () => {
    inviteCodesRepo.delete!.mockResolvedValue({ affected: 1 });

    await expect(service.remove('school-1', 'invite-1')).resolves.toEqual({
      deleted: true,
    });
    expect(inviteCodesRepo.delete).toHaveBeenCalledWith({
      id: 'invite-1',
      schoolId: 'school-1',
    });
  });
});
