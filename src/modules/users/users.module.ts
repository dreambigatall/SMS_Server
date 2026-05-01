import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { UsersController } from './users.controller';
import { User } from './entities/user.entity';
import { StaffProfile } from './entities/staff-profile.entity';
import { ParentProfile } from './entities/parent-profile.entity';

@Module({
  imports: [TypeOrmModule.forFeature([User, StaffProfile, ParentProfile])],
  controllers: [UsersController],
  providers: [UsersService],
})
export class UsersModule {}
