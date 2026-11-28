import { Injectable } from '@nestjs/common';
import { RegisterWithCodeDto } from './dto/register-with-code.dto';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto, StudentLoginDto } from './dto/session.dto';
import { InviteRegistrationService } from './services/invite-registration.service';
import { LoginSessionService } from './services/login-session.service';
import { ClientMeta } from '../sessions/refresh-token.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly inviteRegistrationService: InviteRegistrationService,
    private readonly loginSessionService: LoginSessionService,
  ) {}

  async login(dto: LoginDto, meta?: ClientMeta) {
    return await this.loginSessionService.login(dto, meta);
  }

  async studentLogin(dto: StudentLoginDto, meta?: ClientMeta) {
    return await this.loginSessionService.studentLogin(dto, meta);
  }

  async me(userId: string, schoolId: string) {
    return await this.loginSessionService.me(userId, schoolId);
  }

  async refresh(refreshToken: string, meta?: ClientMeta) {
    return await this.loginSessionService.refresh(refreshToken, meta);
  }

  async logout(refreshToken: string) {
    return await this.loginSessionService.logout(refreshToken);
  }

  async logoutAll(userId: string, schoolId: string) {
    return await this.loginSessionService.logoutAll(userId, schoolId);
  }

  async changePassword(
    userId: string,
    schoolId: string,
    dto: ChangePasswordDto,
    meta?: ClientMeta,
  ) {
    return await this.loginSessionService.changePassword(
      userId,
      schoolId,
      dto,
      meta,
    );
  }

  async registerWithCode(dto: RegisterWithCodeDto) {
    return await this.inviteRegistrationService.registerWithCode(dto);
  }
}
