import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { User } from './entities/user.entity';
import { StaffProfile } from './entities/staff-profile.entity';
import { ParentProfile } from './entities/parent-profile.entity';
import { Role } from '../roles/entities/role.entity';
import { Student } from '../students/entities/student.entity';
import { UserManagementService } from './services/user-management.service';
import { UserLookupService } from './services/user-lookup.service';
import { StudentProfile } from './entities/student-profile.entity';
import { SessionsModule } from '../sessions/sessions.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      StaffProfile,
      ParentProfile,
      StudentProfile,
      Role,
      Student,
    ]),
    SessionsModule,
  ],
  controllers: [UsersController],
  providers: [UsersService, UserManagementService, UserLookupService],
})
export class UsersModule {}
