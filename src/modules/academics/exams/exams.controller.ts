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
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequireAnyPermissions } from '../../auth/permissions.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { CreateExamPeriodDto } from './dto/create-exam-period.dto';
import {
  ExamAssignmentsQueryDto,
  ExamMissingScoresQueryDto,
  ExamPeriodsQueryDto,
  ExamScoreGridQueryDto,
} from './dto/exam-query.dto';
import { SaveExamScoresDto } from './dto/save-exam-scores.dto';
import { UpdateExamPeriodStatusDto } from './dto/update-exam-period-status.dto';
import { ExamsService } from './exams.service';

@Controller('exams')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Get('periods')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_EXAMS,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
  )
  findPeriods(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: ExamPeriodsQueryDto,
  ) {
    return this.examsService.findPeriods(user, query);
  }

  @Post('periods')
  @RequireAnyPermissions(PermissionKeys.MANAGE_EXAMS)
  createPeriod(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateExamPeriodDto,
  ) {
    return this.examsService.createPeriod(user, dto);
  }

  @Patch('periods/:id/status')
  @RequireAnyPermissions(PermissionKeys.MANAGE_EXAMS)
  updatePeriodStatus(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateExamPeriodStatusDto,
  ) {
    return this.examsService.updatePeriodStatus(user, id, dto);
  }

  @Get('my-assignments')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_EXAMS,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
  )
  findMyAssignments(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: ExamAssignmentsQueryDto,
  ) {
    return this.examsService.findMyAssignments(user, query);
  }

  @Get('periods/:id/missing-scores')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_EXAMS,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
  )
  getMissingScores(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query() query: ExamMissingScoresQueryDto,
  ) {
    return this.examsService.getMissingScores(user, id, query);
  }

  @Get('periods/:id/grid')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_EXAMS,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
  )
  getScoreGrid(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Query() query: ExamScoreGridQueryDto,
  ) {
    return this.examsService.getScoreGrid(user, id, query);
  }

  @Post('periods/:id/scores')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_EXAMS,
    PermissionKeys.ENTER_EXAM_SCORES,
  )
  saveScores(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: SaveExamScoresDto,
  ) {
    return this.examsService.saveScores(user, id, dto);
  }
}
