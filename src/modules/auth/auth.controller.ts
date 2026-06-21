import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterWithCodeDto } from './dto/register-with-code.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from './decorators/current-user.decorator';
import { RateLimit } from '../../common/rate-limit/rate-limit.decorator';
import { RateLimitGuard } from '../../common/rate-limit/rate-limit.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @UseGuards(RateLimitGuard)
  @RateLimit({ name: 'auth_login', max: 10, windowMs: 5 * 60 * 1000 })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUserDecorator() user: CurrentUser) {
    return this.authService.me(user.userId, user.schoolId);
  }

  @Post('refresh')
  @UseGuards(JwtAuthGuard)
  refresh(@CurrentUserDecorator() user: CurrentUser) {
    return this.authService.refresh(user.userId, user.schoolId);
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
