import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import {
  RequireAnyPermissions,
  RequirePermissions,
} from '../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../roles/permission-keys';
import {
  BulkCreateStudentAccountsDto,
  CreateStudentAccountDto,
  UpdateStudentAccountStatusDto,
} from './dto/student-account.dto';
import { StudentAccountsService } from './services/student-accounts.service';

/**
 * Admin management of student login accounts. Responses that contain
 * temporary passwords are marked no-store so proxies/browsers don't cache them.
 */
@Controller('students')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudentAccountsController {
  constructor(private readonly accounts: StudentAccountsService) {}

  @Post('accounts/bulk')
  @RequirePermissions(PermissionKeys.MANAGE_STUDENT_ACCOUNTS)
  @Header('Cache-Control', 'no-store')
  bulkCreate(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: BulkCreateStudentAccountsDto,
  ) {
    return this.accounts.bulkCreate(user.schoolId, user.userId, dto);
  }

  @Get(':id/account')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_STUDENT_ACCOUNTS,
    PermissionKeys.VIEW_STUDENTS,
  )
  getAccount(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.accounts.getAccount(user.schoolId, id);
  }

  @Post(':id/account')
  @RequirePermissions(PermissionKeys.MANAGE_STUDENT_ACCOUNTS)
  @Header('Cache-Control', 'no-store')
  createAccount(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreateStudentAccountDto,
  ) {
    return this.accounts.createAccount(user.schoolId, user.userId, id, dto);
  }

  @Post(':id/account/reset-password')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PermissionKeys.MANAGE_STUDENT_ACCOUNTS)
  @Header('Cache-Control', 'no-store')
  resetPassword(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.accounts.resetPassword(user.schoolId, user.userId, id);
  }

  @Patch(':id/account/status')
  @RequirePermissions(PermissionKeys.MANAGE_STUDENT_ACCOUNTS)
  updateStatus(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateStudentAccountStatusDto,
  ) {
    return this.accounts.updateStatus(user.schoolId, user.userId, id, dto);
  }
}
