import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { InviteCode } from '../invite-codes/entities/invite-code.entity';
import { User } from '../users/entities/user.entity';
import { StaffProfile } from '../users/entities/staff-profile.entity';
import { ParentProfile } from '../users/entities/parent-profile.entity';
import { Student } from '../students/entities/student.entity';
import { Role } from '../roles/entities/role.entity';
import { School } from '../schools/entities/school.entity';
import { JwtStrategy } from './jwt.strategy';
import { InviteRegistrationService } from './services/invite-registration.service';
import { LoginSessionService } from './services/login-session.service';
import { AcademicsModule } from '../academics/academics.module';

@Module({
  imports: [
    ConfigModule,
    PassportModule,
    AcademicsModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: { expiresIn: '12h' },
      }),
    }),
    TypeOrmModule.forFeature([
      InviteCode,
      User,
      StaffProfile,
      ParentProfile,
      Student,
      Role,
      School,
    ]),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    InviteRegistrationService,
    LoginSessionService,
  ],
})
export class AuthModule {}
