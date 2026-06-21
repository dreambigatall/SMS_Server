import { Injectable } from '@nestjs/common';
import { RegisterWithCodeDto } from './dto/register-with-code.dto';
import { LoginDto } from './dto/login.dto';
import { InviteRegistrationService } from './services/invite-registration.service';
import { LoginSessionService } from './services/login-session.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly inviteRegistrationService: InviteRegistrationService,
    private readonly loginSessionService: LoginSessionService,
  ) {}

  async login(dto: LoginDto) {
    return await this.loginSessionService.login(dto);
  }

  async me(userId: string, schoolId: string) {
    return await this.loginSessionService.me(userId, schoolId);
  }

  async refresh(userId: string, schoolId: string) {
    return await this.loginSessionService.refresh(userId, schoolId);
  }

  async registerWithCode(dto: RegisterWithCodeDto) {
    return await this.inviteRegistrationService.registerWithCode(dto);
  }
}
