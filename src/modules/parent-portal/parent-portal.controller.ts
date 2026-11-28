import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { ParentPortalService } from './parent-portal.service';
import {
  ParentAttendanceQueryDto,
  ParentReportCardsQueryDto,
} from './dto/parent-portal-query.dto';
import { ParentAlertsQueryDto } from './dto/parent-alerts-query.dto';

@Controller('parent-portal')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ParentPortalController {
  constructor(private readonly parentPortalService: ParentPortalService) {}

  @Get('alerts')
  @RequirePermissions('view_child_attendance')
  listAlerts(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: ParentAlertsQueryDto,
  ) {
    return this.parentPortalService.listAlerts(user, query);
  }

  @Patch('alerts/:alertId/view')
  @RequirePermissions('view_child_attendance')
  markAlertViewed(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('alertId', new ParseUUIDPipe({ version: '4' })) alertId: string,
  ) {
    return this.parentPortalService.markAlertViewed(user, alertId);
  }

  @Get('children')
  @RequirePermissions('view_parent_portal')
  listChildren(@CurrentUserDecorator() user: CurrentUser) {
    return this.parentPortalService.listChildren(user);
  }

  @Get('children/:studentId/overview')
  @RequirePermissions('view_parent_portal')
  getChildOverview(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('studentId', new ParseUUIDPipe({ version: '4' })) studentId: string,
  ) {
    return this.parentPortalService.getChildOverview(user, studentId);
  }

  @Get('children/:studentId/alerts')
  @RequirePermissions('view_child_attendance')
  listChildAlerts(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('studentId', new ParseUUIDPipe({ version: '4' })) studentId: string,
    @Query() query: ParentAlertsQueryDto,
  ) {
    return this.parentPortalService.listAlerts(user, query, studentId);
  }

  @Get('children/:studentId/enrollments')
  @RequirePermissions('view_parent_portal')
  listChildEnrollments(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('studentId', new ParseUUIDPipe({ version: '4' })) studentId: string,
  ) {
    return this.parentPortalService.listChildEnrollments(user, studentId);
  }

  @Get('children/:studentId/attendance')
  @RequirePermissions('view_child_attendance')
  getChildAttendance(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('studentId', new ParseUUIDPipe({ version: '4' })) studentId: string,
    @Query() query: ParentAttendanceQueryDto,
  ) {
    return this.parentPortalService.getChildAttendance(user, studentId, query);
  }

  @Get('children/:studentId/report-cards')
  @RequirePermissions('view_child_report_cards')
  listReportCards(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('studentId', new ParseUUIDPipe({ version: '4' })) studentId: string,
    @Query() query: ParentReportCardsQueryDto,
  ) {
    return this.parentPortalService.listReportCards(user, studentId, query);
  }

  @Get('children/:studentId/report-cards/published')
  @RequirePermissions('view_child_report_cards')
  getPublishedReportCard(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('studentId', new ParseUUIDPipe({ version: '4' })) studentId: string,
    @Query() query: ParentReportCardsQueryDto,
  ) {
    return this.parentPortalService.getPublishedReportCard(
      user,
      studentId,
      query,
    );
  }
}
