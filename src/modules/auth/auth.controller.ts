import { Body, Controller, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterWithCodeDto } from './dto/register-with-code.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('register-with-code')
  registerWithCode(@Body() dto: RegisterWithCodeDto) {
    return this.authService.registerWithCode(dto);
  }
}
