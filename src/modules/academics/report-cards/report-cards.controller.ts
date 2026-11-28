import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import {
  RequireAnyPermissions,
  RequirePermissions,
} from '../../auth/permissions.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import { PublishReportCardDto } from './dto/publish-report-card.dto';
import { BulkPublishReportCardsDto } from './dto/bulk-publish-report-cards.dto';
import { ReportCardPreviewQueryDto } from './dto/report-card-preview-query.dto';
import { ReportCardsService } from './report-cards.service';

@Controller('report-cards')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportCardsController {
  constructor(private readonly reportCardsService: ReportCardsService) {}

  @Get('preview')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_RESULT_RULES,
    PermissionKeys.VIEW_RESULT_RULES,
    PermissionKeys.MANAGE_GRADEBOOK,
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.VIEW_GRADEBOOK,
    PermissionKeys.MANAGE_EXAMS,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
  )
  preview(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: ReportCardPreviewQueryDto,
  ) {
    return this.reportCardsService.preview(user, query);
  }

  @Get('published')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_RESULT_RULES,
    PermissionKeys.VIEW_RESULT_RULES,
    PermissionKeys.MANAGE_GRADEBOOK,
    PermissionKeys.MANAGE_EXAMS,
  )
  findPublished(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: ReportCardPreviewQueryDto,
  ) {
    return this.reportCardsService.findPublished(user, query);
  }

  @Post('publish/bulk')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_RESULT_RULES,
    PermissionKeys.MANAGE_GRADEBOOK,
    PermissionKeys.MANAGE_EXAMS,
  )
  publishBulk(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: BulkPublishReportCardsDto,
  ) {
    return this.reportCardsService.publishBulk(user, dto);
  }

  @Post('publish')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_RESULT_RULES,
    PermissionKeys.MANAGE_GRADEBOOK,
    PermissionKeys.MANAGE_EXAMS,
  )
  publish(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: PublishReportCardDto,
  ) {
    return this.reportCardsService.publish(user, dto);
  }

  @Patch('published/:id/lock')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_RESULT_RULES,
    PermissionKeys.MANAGE_GRADEBOOK,
    PermissionKeys.MANAGE_EXAMS,
  )
  lock(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.reportCardsService.lock(user, id);
  }
}
