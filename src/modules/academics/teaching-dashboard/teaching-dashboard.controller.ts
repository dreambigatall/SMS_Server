import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequireAnyPermissions } from '../../auth/permissions.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import { TeachingDashboardQueryDto } from './dto/teaching-dashboard-query.dto';
import { TeachingDashboardService } from './teaching-dashboard.service';

@Controller('teaching')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TeachingDashboardController {
  constructor(
    private readonly teachingDashboardService: TeachingDashboardService,
  ) {}

  @Get('dashboard')
  @RequireAnyPermissions(
    PermissionKeys.TAKE_ATTENDANCE,
    PermissionKeys.VIEW_ATTENDANCE,
    PermissionKeys.MANAGE_ATTENDANCE,
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.VIEW_GRADEBOOK,
    PermissionKeys.MANAGE_GRADEBOOK,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
    PermissionKeys.MANAGE_EXAMS,
  )
  dashboard(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: TeachingDashboardQueryDto,
  ) {
    return this.teachingDashboardService.getDashboard(user, query);
  }
}
