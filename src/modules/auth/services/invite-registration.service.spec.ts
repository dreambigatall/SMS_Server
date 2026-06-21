import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ProfileType } from '../../../common/enums/profile-type.enum';
import { InviteRegistrationService } from './invite-registration.service';

describe('InviteRegistrationService', () => {
  let service: InviteRegistrationService;
  let dataSource: { transaction: jest.Mock };

  beforeEach(() => {
    dataSource = {
      transaction: jest.fn(),
    };
    service = new InviteRegistrationService(dataSource as unknown as DataSource);
  });

  it('rejects missing invite codes', async () => {
    const manager = {
      getRepository: jest.fn().mockReturnValue({
        findOne: jest.fn().mockResolvedValue(null),
      }),
    };
    dataSource.transaction.mockImplementation(async (cb) => cb(manager));

    await expect(
      service.registerWithCode({
        inviteCode: 'INV-1',
        email: 'parent@example.com',
        password: 'password123',
        firstName: 'Ada',
        lastName: 'Lovelace',
      }),
    ).rejects.toThrow(new NotFoundException('Invite code not found'));
  });

  it('rejects parent invites missing linked student ids', async () => {
    const manager = {
      getRepository: jest.fn().mockReturnValue({
        findOne: jest.fn().mockResolvedValue({
          code: 'INV-1',
          profileType: ProfileType.PARENT,
          linkedStudentId: null,
          usesCount: 0,
          maxUses: 1,
          expiresAt: null,
        }),
      }),
    };
    dataSource.transaction.mockImplementation(async (cb) => cb(manager));

    await expect(
      service.registerWithCode({
        inviteCode: 'INV-1',
        email: 'parent@example.com',
        password: 'password123',
        firstName: 'Ada',
        lastName: 'Lovelace',
      }),
    ).rejects.toThrow(
      new BadRequestException(
        'Invite code is missing linkedStudentId for PARENT registration',
      ),
    );
  });

  it('maps duplicate-user errors to an email conflict', async () => {
    const inviteCodesRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'invite-1',
        code: 'INV-1',
        schoolId: 'school-1',
        roleId: 'role-1',
        profileType: ProfileType.STAFF,
        linkedStudentId: null,
        usesCount: 0,
        maxUses: 1,
        expiresAt: null,
      }),
    };
    const usersRepo = {
      create: jest.fn().mockReturnValue({}),
      save: jest.fn().mockRejectedValue({ code: '23505' }),
    };
    const manager = {
      getRepository: jest
        .fn()
        .mockReturnValueOnce(inviteCodesRepo)
        .mockReturnValueOnce(usersRepo)
        .mockReturnValueOnce({})
        .mockReturnValueOnce({})
        .mockReturnValueOnce({})
        .mockReturnValueOnce({
          createQueryBuilder: jest.fn().mockReturnValue({
            innerJoin: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            getMany: jest.fn().mockResolvedValue([{ id: 'role-1' }]),
          }),
          findOne: jest.fn().mockResolvedValue({ id: 'role-1' }),
        }),
    };
    dataSource.transaction.mockImplementation(async (cb) => cb(manager));

    await expect(
      service.registerWithCode({
        inviteCode: 'INV-1',
        email: 'staff@example.com',
        password: 'password123',
        firstName: 'Ada',
        lastName: 'Lovelace',
      }),
    ).rejects.toThrow(new ConflictException('Email already exists'));
  });
});
