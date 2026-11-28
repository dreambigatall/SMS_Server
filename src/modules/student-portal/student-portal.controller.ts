import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../roles/permission-keys';
import { StudentPortalService } from './student-portal.service';

@Controller('student-portal')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PermissionKeys.VIEW_STUDENT_PORTAL)
export class StudentPortalController {
  constructor(private readonly studentPortalService: StudentPortalService) {}

  @Get('me')
  me(@CurrentUserDecorator() user: CurrentUser) {
    return this.studentPortalService.me(user);
  }
}
