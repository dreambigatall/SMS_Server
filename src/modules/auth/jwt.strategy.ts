import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { JwtPayload } from './types/jwt-payload';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { AppUnauthorizedException } from '../../common/errors/app-exceptions';
import { AppErrorCodes } from '../../common/errors/app-error-codes';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.usersRepo.findOne({
      where: {
        id: payload.sub,
        schoolId: payload.schoolId,
        deletedAt: IsNull(),
      },
      select: ['id', 'schoolId', 'status', 'tokenVersion'],
    });

    if (!user || user.status !== RecordStatus.ACTIVE) {
      throw new AppUnauthorizedException(
        'User account is not active',
        AppErrorCodes.USER_NOT_ACTIVE,
      );
    }

    // Always enforced. Clients recover from SESSION_INVALIDATED by calling
    // POST /auth/refresh with their refresh token (no access token needed).
    if ((user.tokenVersion ?? 1) !== (payload.tokenVersion ?? 0)) {
      throw new AppUnauthorizedException(
        'Session has been invalidated. Please sign in again.',
        AppErrorCodes.SESSION_INVALIDATED,
        { reason: 'TOKEN_VERSION_MISMATCH' },
      );
    }

    return {
      userId: payload.sub,
      schoolId: payload.schoolId,
      permissions: payload.permissions,
      tokenVersion: payload.tokenVersion,
    };
  }
}
