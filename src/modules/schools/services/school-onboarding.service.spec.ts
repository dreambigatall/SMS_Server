import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { SchoolOnboardingService } from './school-onboarding.service';

describe('SchoolOnboardingService', () => {
  let service: SchoolOnboardingService;
  let dataSource: { transaction: jest.Mock };

  beforeEach(() => {
    dataSource = {
      transaction: jest.fn(),
    };
    service = new SchoolOnboardingService(dataSource as unknown as DataSource);
  });

  it('maps unique-constraint errors to a school onboarding conflict', async () => {
    dataSource.transaction.mockRejectedValue({ code: '23505' });

    await expect(
      service.createSchoolWithOwner({
        schoolName: 'Alpha',
        schoolCode: 'ALPHA',
        contactEmail: 'owner@example.com',
        ownerFirstName: 'Ada',
        ownerLastName: 'Lovelace',
        ownerPassword: 'password123',
      }),
    ).rejects.toThrow(
      new ConflictException('School code or owner email already exists'),
    );
  });
});
