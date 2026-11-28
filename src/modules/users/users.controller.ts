import {
  Controller,
  Delete,
  Get,
  Body,
  Patch,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateStaffProfileDto } from './dto/update-staff-profile.dto';
import { UpdateParentProfileDto } from './dto/update-parent-profile.dto';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto';
import { LinkParentStudentDto } from './dto/link-parent-student.dto';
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
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.usersService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('approve_users')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() updateUserDto: UpdateUserDto,
  ) {
    return this.usersService.updateStatus(user.schoolId, id, updateUserDto);
  }

  @Patch(':id/staff-profile')
  @RequirePermissions('approve_users')
  updateStaffProfile(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateStaffProfileDto,
  ) {
    return this.usersService.updateStaffProfile(user.schoolId, userId, dto);
  }

  @Patch(':id/parent-profile')
  @RequirePermissions('approve_users')
  updateParentProfile(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateParentProfileDto,
  ) {
    return this.usersService.updateParentProfile(user.schoolId, userId, dto);
  }

  @Post(':id/parent-students')
  @RequirePermissions('approve_users')
  linkParentStudent(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: LinkParentStudentDto,
  ) {
    return this.usersService.linkStudentToParent(
      user.schoolId,
      userId,
      dto.studentId,
    );
  }

  @Delete(':id/parent-students/:studentId')
  @RequirePermissions('approve_users')
  unlinkParentStudent(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Param('studentId', new ParseUUIDPipe({ version: '4' })) studentId: string,
  ) {
    return this.usersService.unlinkStudentFromParent(
      user.schoolId,
      userId,
      studentId,
    );
  }

  @Patch(':id/roles')
  @RequirePermissions('manage_roles')
  updateRoles(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateUserRolesDto,
  ) {
    return this.usersService.updateRoles(user.schoolId, userId, dto);
  }

  @Delete(':id')
  @RequirePermissions('approve_users')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.usersService.remove(user.schoolId, id, user.userId);
  }
}
