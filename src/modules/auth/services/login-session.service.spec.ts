import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { LoginSessionService } from './login-session.service';
import { AcademicContextService } from '../../academics/academic-context/academic-context.service';

describe('LoginSessionService', () => {
  let service: LoginSessionService;
  let dataSource: { getRepository: jest.Mock };
  let jwtService: { signAsync: jest.Mock };
  let academicContextService: { onboardingSummary: jest.Mock };

  beforeEach(() => {
    dataSource = {
      getRepository: jest.fn(),
    };
    jwtService = {
      signAsync: jest.fn(),
    };
    academicContextService = {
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
    );
  });

  it('rejects invalid credentials when the user does not exist', async () => {
    dataSource.getRepository.mockReturnValueOnce({
      findOne: jest.fn().mockResolvedValue(null),
    });

    await expect(
      service.login({ email: 'missing@example.com', password: 'password123' }),
    ).rejects.toThrow(new UnauthorizedException('Invalid credentials'));
  });

  it('rejects login when the school is not active', async () => {
    dataSource.getRepository
      .mockReturnValueOnce({
        findOne: jest.fn().mockResolvedValue({
          id: 'user-1',
          schoolId: 'school-1',
          roleId: 'role-1',
          passwordHash:
            '$2a$10$S0RJiqL4r6P0mG4QnQY23eLRfom0sX3IhW4mI7G5c4k2T1x1xH0Hi',
          status: RecordStatus.ACTIVE,
        }),
      })
      .mockReturnValueOnce({
        findOne: jest.fn().mockResolvedValue({
          id: 'school-1',
          status: RecordStatus.PENDING,
        }),
      })
      .mockReturnValueOnce({});

    jest
      .spyOn(require('bcryptjs'), 'compare')
      .mockResolvedValueOnce(true as never);

    await expect(
      service.login({ email: 'user@example.com', password: 'password123' }),
    ).rejects.toThrow(
      new UnauthorizedException('Waiting for platform approval'),
    );
  });

  it('refreshes a session from the latest user roles', async () => {
    const usersRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'user-1',
        schoolId: 'school-1',
        roleId: 'role-1',
        status: RecordStatus.ACTIVE,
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
      }),
    };
    const schoolsRepo = {
      findOne: jest.fn().mockResolvedValue({
        id: 'school-1',
        status: RecordStatus.ACTIVE,
      }),
    };
    const rolesRepo = {};
    dataSource.getRepository
      .mockReturnValueOnce(usersRepo)
      .mockReturnValueOnce(schoolsRepo)
      .mockReturnValueOnce(rolesRepo);
    jwtService.signAsync.mockResolvedValue('fresh-token');

    await expect(service.refresh('user-1', 'school-1')).resolves.toMatchObject({
      accessToken: 'fresh-token',
      user: {
        id: 'user-1',
        roleIds: ['role-2'],
        permissions: ['view_students'],
      },
      onboarding: {
        showWizard: true,
        complete: false,
        nextStep: 'academic_year',
      },
    });
  });
});
