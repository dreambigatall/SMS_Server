import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { DataSource, EntityManager, IsNull } from 'typeorm';
import { AppErrorCodes } from '../../common/errors/app-error-codes';
import { AppUnauthorizedException } from '../../common/errors/app-exceptions';
import {
  RefreshToken,
  RefreshTokenRevokeReason,
} from './entities/refresh-token.entity';

export type ClientMeta = {
  ip?: string | null;
  userAgent?: string | null;
};

export type IssuedRefreshToken = {
  token: string;
  expiresAt: Date;
};

type RotateOutcome =
  | {
      kind: 'ok';
      userId: string;
      schoolId: string;
      refreshToken: IssuedRefreshToken;
    }
  | { kind: 'invalid'; reason: string }
  | { kind: 'reused'; familyId: string };

@Injectable()
export class RefreshTokenService {
  /**
   * A rotated token presented again within this window is treated as a
   * benign race (two tabs refreshing at once) rather than theft.
   */
  static readonly REUSE_GRACE_MS = 10_000;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly config: ConfigService,
  ) {}

  static hash(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  async issue(
    user: { id: string; schoolId: string },
    meta: ClientMeta = {},
    manager: EntityManager = this.dataSource.manager,
  ): Promise<IssuedRefreshToken> {
    const { issued } = await this.insertToken(
      manager,
      user,
      randomUUID(),
      meta,
    );
    return issued;
  }

  /**
   * Exchanges a valid refresh token for a new one (rotation). Presenting a
   * token that was already rotated revokes every token in its family.
   */
  async rotate(rawToken: string, meta: ClientMeta = {}) {
    const tokenHash = RefreshTokenService.hash(rawToken);

    const outcome = await this.dataSource.transaction(
      async (manager): Promise<RotateOutcome> => {
        const repo = manager.getRepository(RefreshToken);
        const row = await repo.findOne({
          where: { tokenHash },
          lock: { mode: 'pessimistic_write' },
        });
        const now = new Date();

        if (!row) return { kind: 'invalid', reason: 'NOT_FOUND' };

        if (row.revokedAt) {
          const rotatedRecently =
            row.revokedReason === RefreshTokenRevokeReason.ROTATED &&
            now.getTime() - row.revokedAt.getTime() <
              RefreshTokenService.REUSE_GRACE_MS;
          if (rotatedRecently) {
            return { kind: 'invalid', reason: 'ALREADY_ROTATED' };
          }
          if (row.revokedReason === RefreshTokenRevokeReason.ROTATED) {
            return { kind: 'reused', familyId: row.familyId };
          }
          return { kind: 'invalid', reason: 'REVOKED' };
        }

        if (row.expiresAt.getTime() <= now.getTime()) {
          return { kind: 'invalid', reason: 'EXPIRED' };
        }

        const { issued, id } = await this.insertToken(
          manager,
          { id: row.userId, schoolId: row.schoolId },
          row.familyId,
          meta,
        );
        row.revokedAt = now;
        row.revokedReason = RefreshTokenRevokeReason.ROTATED;
        row.replacedByTokenId = id;
        await repo.save(row);

        return {
          kind: 'ok',
          userId: row.userId,
          schoolId: row.schoolId,
          refreshToken: issued,
        };
      },
    );

    if (outcome.kind === 'reused') {
      // Runs outside the transaction above so the revocation is committed
      // even though the request itself fails.
      await this.revokeFamily(
        outcome.familyId,
        RefreshTokenRevokeReason.REUSE_DETECTED,
      );
      throw new AppUnauthorizedException(
        'Refresh token was already used. All sessions from this login have been signed out.',
        AppErrorCodes.REFRESH_TOKEN_REUSED,
      );
    }

    if (outcome.kind === 'invalid') {
      throw new AppUnauthorizedException(
        'Refresh token is invalid or expired. Please sign in again.',
        AppErrorCodes.INVALID_REFRESH_TOKEN,
        { reason: outcome.reason },
      );
    }

    return outcome;
  }

  /** Logout: revokes the session (token family) the given token belongs to. */
  async revokeSessionByToken(
    rawToken: string,
    reason = RefreshTokenRevokeReason.LOGOUT,
  ) {
    const row = await this.dataSource.getRepository(RefreshToken).findOne({
      where: { tokenHash: RefreshTokenService.hash(rawToken) },
    });
    if (!row) return { revoked: false };
    await this.revokeFamily(row.familyId, reason);
    return { revoked: true };
  }

  async revokeAllForUser(
    userId: string,
    reason: RefreshTokenRevokeReason,
    manager: EntityManager = this.dataSource.manager,
  ) {
    await manager
      .getRepository(RefreshToken)
      .update(
        { userId, revokedAt: IsNull() },
        { revokedAt: new Date(), revokedReason: reason },
      );
  }

  private async revokeFamily(
    familyId: string,
    reason: RefreshTokenRevokeReason,
  ) {
    await this.dataSource
      .getRepository(RefreshToken)
      .update(
        { familyId, revokedAt: IsNull() },
        { revokedAt: new Date(), revokedReason: reason },
      );
  }

  private async insertToken(
    manager: EntityManager,
    user: { id: string; schoolId: string },
    familyId: string,
    meta: ClientMeta,
  ) {
    const token = randomBytes(48).toString('base64url');
    const ttlDays = this.config.get<number>('REFRESH_TOKEN_TTL_DAYS') ?? 30;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

    const saved = await manager.getRepository(RefreshToken).save(
      manager.getRepository(RefreshToken).create({
        userId: user.id,
        schoolId: user.schoolId,
        familyId,
        tokenHash: RefreshTokenService.hash(token),
        expiresAt,
        createdByIp: meta.ip?.slice(0, 64) ?? null,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
      }),
    );

    return { id: saved.id, issued: { token, expiresAt } };
  }
}
