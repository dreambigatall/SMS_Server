import {
  Controller,
  Get,
  Body,
  Patch,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateStaffProfileDto } from './dto/update-staff-profile.dto';
import { UpdateParentProfileDto } from './dto/update-parent-profile.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../common/dtos/pagination.dto';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('approve_users')
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() pagination: PaginationQueryDto,
  ) {
    return this.usersService.findAll(user.schoolId, pagination);
  }

  @Get('pending')
  @RequirePermissions('approve_users')
  findPending(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() pagination: PaginationQueryDto,
  ) {
    return this.usersService.findPendingApprovals(user.schoolId, pagination);
  }

  @Get(':id')
  @RequirePermissions('approve_users')
  findOne(@CurrentUserDecorator() user: CurrentUser, @Param('id') id: string) {
    return this.usersService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('approve_users')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id') id: string,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.usersService.updateStatus(user.schoolId, id, updateUserDto);
  }

  @Patch(':id/staff-profile')
  @RequirePermissions('approve_users')
  updateStaffProfile(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id') userId: string,
    @Body() dto: UpdateStaffProfileDto,
  ) {
    return this.usersService.updateStaffProfile(user.schoolId, userId, dto);
  }

  @Patch(':id/parent-profile')
  @RequirePermissions('approve_users')
  updateParentProfile(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id') userId: string,
    @Body() dto: UpdateParentProfileDto,
  ) {
    return this.usersService.updateParentProfile(user.schoolId, userId, dto);
  }
}
