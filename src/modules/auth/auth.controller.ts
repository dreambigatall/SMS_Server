import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterWithCodeDto } from './dto/register-with-code.dto';
import {
  ChangePasswordDto,
  LogoutDto,
  RefreshSessionDto,
  StudentLoginDto,
} from './dto/session.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from './decorators/current-user.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { RateLimitGuard } from '../../common/rate-limit/rate-limit.guard';
import { ClientMeta } from '../sessions/refresh-token.service';

function clientMeta(req: Request): ClientMeta {
  return {
    ip: req.ip ?? null,
    userAgent: req.get('user-agent') ?? null,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'auth_login', max: 10, windowMs: 5 * 60 * 1000 })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, clientMeta(req));
  }

  @Post('student-login')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'auth_student_login', max: 10, windowMs: 5 * 60 * 1000 })
  studentLogin(@Body() dto: StudentLoginDto, @Req() req: Request) {
    return this.authService.studentLogin(dto, clientMeta(req));
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUserDecorator() user: CurrentUser) {
    return this.authService.me(user.userId, user.schoolId);
  }

  /**
   * Exchanges a refresh token for a new access + refresh token pair.
   * Works even after the access token expired or was invalidated by a role
   * change; fails once the session itself was revoked.
   */
  @Post('refresh')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'auth_refresh', max: 60, windowMs: 5 * 60 * 1000 })
  refresh(@Body() dto: RefreshSessionDto, @Req() req: Request) {
    return this.authService.refresh(dto.refreshToken, clientMeta(req));
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'auth_logout', max: 30, windowMs: 5 * 60 * 1000 })
  logout(@Body() dto: LogoutDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  logoutAll(@CurrentUserDecorator() user: CurrentUser) {
    return this.authService.logoutAll(user.userId, user.schoolId);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RateLimitGuard)
  @RateLimit({ name: 'auth_change_password', max: 5, windowMs: 15 * 60 * 1000 })
  changePassword(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: Request,
  ) {
    return this.authService.changePassword(
      user.userId,
      user.schoolId,
      dto,
      clientMeta(req),
    );
  }

  @Post('register-with-code')
  @UseGuards(RateLimitGuard)
  @RateLimit({
    name: 'auth_register_with_code',
    max: 10,
    windowMs: 10 * 60 * 1000,
  })
  registerWithCode(@Body() dto: RegisterWithCodeDto) {
    return this.authService.registerWithCode(dto);
  }
}
