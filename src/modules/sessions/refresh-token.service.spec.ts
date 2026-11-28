import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { AppErrorCodes } from '../../common/errors/app-error-codes';
import { RefreshTokenRevokeReason } from './entities/refresh-token.entity';
import { RefreshTokenService } from './refresh-token.service';

describe('RefreshTokenService', () => {
  let service: RefreshTokenService;
  let repo: {
    findOne: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };

  const storedRow = (overrides: Record<string, unknown> = {}) => ({
    id: 'tok-1',
    userId: 'user-1',
    schoolId: 'school-1',
    familyId: 'family-1',
    tokenHash: RefreshTokenService.hash('raw-token'),
    expiresAt: new Date(Date.now() + 60_000),
    revokedAt: null,
    revokedReason: null,
    ...overrides,
  });

  beforeEach(() => {
    repo = {
      findOne: jest.fn(),
      save: jest.fn(async (value) => ({ id: 'tok-new', ...value })),
      create: jest.fn((value) => value),
      update: jest.fn(),
    };
    const manager = { getRepository: () => repo };
    const dataSource = {
      manager,
      getRepository: () => repo,
      transaction: jest.fn(async (work) => work(manager)),
    };
    service = new RefreshTokenService(
      dataSource as unknown as DataSource,
      { get: jest.fn().mockReturnValue(30) } as unknown as ConfigService,
    );
  });

  it('stores only a hash of the issued token', async () => {
    const issued = await service.issue({ id: 'user-1', schoolId: 'school-1' });

    expect(issued.token).toHaveLength(64);
    const saved = repo.save.mock.calls[0][0];
    expect(saved.tokenHash).toBe(RefreshTokenService.hash(issued.token));
    expect(saved.tokenHash).not.toBe(issued.token);
    expect(issued.expiresAt.getTime()).toBeGreaterThan(
      Date.now() + 29 * 24 * 60 * 60 * 1000,
    );
  });

  it('rotates a valid token within the same family', async () => {
    const row = storedRow();
    repo.findOne.mockResolvedValue(row);

    const result = await service.rotate('raw-token');

    expect(result).toMatchObject({ userId: 'user-1', schoolId: 'school-1' });
    expect(result.refreshToken.token).not.toBe('raw-token');
    expect(row.revokedReason).toBe(RefreshTokenRevokeReason.ROTATED);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: 'family-1' }),
    );
  });

  it('rejects unknown tokens', async () => {
    repo.findOne.mockResolvedValue(null);
    await expect(service.rotate('nope')).rejects.toMatchObject({
      response: { code: AppErrorCodes.INVALID_REFRESH_TOKEN },
    });
  });

  it('rejects expired tokens', async () => {
    repo.findOne.mockResolvedValue(
      storedRow({ expiresAt: new Date(Date.now() - 1000) }),
    );
    await expect(service.rotate('raw-token')).rejects.toMatchObject({
      response: {
        code: AppErrorCodes.INVALID_REFRESH_TOKEN,
        details: { reason: 'EXPIRED' },
      },
    });
  });

  it('revokes the whole family when a rotated token is replayed', async () => {
    repo.findOne.mockResolvedValue(
      storedRow({
        revokedAt: new Date(Date.now() - 60_000),
        revokedReason: RefreshTokenRevokeReason.ROTATED,
      }),
    );

    await expect(service.rotate('raw-token')).rejects.toMatchObject({
      response: { code: AppErrorCodes.REFRESH_TOKEN_REUSED },
    });
    expect(repo.update).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: 'family-1' }),
      expect.objectContaining({
        revokedReason: RefreshTokenRevokeReason.REUSE_DETECTED,
      }),
    );
  });

  it('treats a replay inside the grace window as a race, not theft', async () => {
    repo.findOne.mockResolvedValue(
      storedRow({
        revokedAt: new Date(),
        revokedReason: RefreshTokenRevokeReason.ROTATED,
      }),
    );

    await expect(service.rotate('raw-token')).rejects.toMatchObject({
      response: {
        code: AppErrorCodes.INVALID_REFRESH_TOKEN,
        details: { reason: 'ALREADY_ROTATED' },
      },
    });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('rejects tokens revoked by logout without touching the family', async () => {
    repo.findOne.mockResolvedValue(
      storedRow({
        revokedAt: new Date(Date.now() - 60_000),
        revokedReason: RefreshTokenRevokeReason.LOGOUT,
      }),
    );
    await expect(service.rotate('raw-token')).rejects.toMatchObject({
      response: { details: { reason: 'REVOKED' } },
    });
    expect(repo.update).not.toHaveBeenCalled();
  });
});
