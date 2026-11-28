import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { InviteCodesService } from './invite-codes.service';
import { InviteCode } from './entities/invite-code.entity';
import { ProfileType } from '../../common/enums/profile-type.enum';
import { PaginationService } from '../../common/services/pagination.service';

type InviteCodeRepoMock = Partial<
  Record<keyof Repository<InviteCode>, jest.Mock>
>;

describe('InviteCodesService', () => {
  let service: InviteCodesService;
  let inviteCodesRepo: InviteCodeRepoMock;
  let dataSource: { transaction: jest.Mock };
  let paginationService: Pick<PaginationService, 'paginate'>;

  beforeEach(() => {
    inviteCodesRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      softDelete: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    dataSource = {
      transaction: jest.fn(),
    };
    paginationService = {
      paginate: jest.fn().mockResolvedValue({ data: [], meta: {} }),
    };

    service = new InviteCodesService(
      inviteCodesRepo as unknown as Repository<InviteCode>,
      dataSource as unknown as DataSource,
      paginationService as PaginationService,
    );
  });

  it('scopes invite-code list queries by school', async () => {
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
    };
    inviteCodesRepo.createQueryBuilder!.mockReturnValue(qb);

    await service.findAll('school-1', {});

    expect(inviteCodesRepo.createQueryBuilder).toHaveBeenCalledWith(
      'inviteCode',
    );
    expect(qb.where).toHaveBeenCalledWith('inviteCode.schoolId = :schoolId', {
      schoolId: 'school-1',
    });
    expect(qb.andWhere).toHaveBeenCalledWith('inviteCode.deletedAt IS NULL');
    expect(paginationService.paginate).toHaveBeenCalledWith(
      qb,
      {},
      {
        defaultSortBy: 'inviteCode.createdAt',
      },
    );
  });

  it('rejects reads outside the current school scope', async () => {
    inviteCodesRepo.findOne!.mockResolvedValue(null);

    await expect(service.findOne('school-1', 'invite-1')).rejects.toThrow(
      new NotFoundException('Invite code not found'),
    );
    expect(inviteCodesRepo.findOne).toHaveBeenCalledWith({
      where: { id: 'invite-1', schoolId: 'school-1' },
      relations: { role: true, roles: true, linkedStudent: true },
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
      new BadRequestException('maxUses cannot be lower than current usesCount'),
    );
  });

  it('scopes delete operations by school', async () => {
    inviteCodesRepo.softDelete!.mockResolvedValue({ affected: 1 });

    await expect(service.remove('school-1', 'invite-1')).resolves.toEqual({
      deleted: true,
    });
    expect(inviteCodesRepo.softDelete).toHaveBeenCalledWith({
      id: 'invite-1',
      schoolId: 'school-1',
    });
  });
});
