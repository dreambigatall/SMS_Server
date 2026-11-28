import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefreshToken } from './entities/refresh-token.entity';
import { RefreshTokenService } from './refresh-token.service';

/**
 * Owns refresh tokens so that auth, user management and student accounts
 * can all revoke sessions without depending on each other.
 */
@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([RefreshToken])],
  providers: [RefreshTokenService],
  exports: [RefreshTokenService],
})
export class SessionsModule {}
