import {
  Body,
  Controller,
  Delete,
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
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import {
  AssessmentsQueryDto,
  GradebookAssignmentsQueryDto,
} from './dto/gradebook-query.dto';
import { SaveAssessmentScoresDto } from './dto/save-assessment-scores.dto';
import { UpdateAssessmentDto } from './dto/update-assessment.dto';
import { GradebookService } from './gradebook.service';

@Controller('gradebook')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class GradebookController {
  constructor(private readonly gradebookService: GradebookService) {}

  @Get('my-assignments')
  @RequireAnyPermissions(
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.VIEW_GRADEBOOK,
    PermissionKeys.MANAGE_GRADEBOOK,
  )
  findMyAssignments(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: GradebookAssignmentsQueryDto,
  ) {
    return this.gradebookService.findMyAssignments(user, query);
  }

  @Get('assessments')
  @RequireAnyPermissions(
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.VIEW_GRADEBOOK,
    PermissionKeys.MANAGE_GRADEBOOK,
  )
  findAssessments(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: AssessmentsQueryDto,
  ) {
    return this.gradebookService.findAssessments(user, query);
  }

  @Post('assessments')
  @RequireAnyPermissions(
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.MANAGE_GRADEBOOK,
  )
  createAssessment(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateAssessmentDto,
  ) {
    return this.gradebookService.createAssessment(user, dto);
  }

  @Patch('assessments/:id')
  @RequireAnyPermissions(
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.MANAGE_GRADEBOOK,
  )
  updateAssessment(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateAssessmentDto,
  ) {
    return this.gradebookService.updateAssessment(user, id, dto);
  }

  @Delete('assessments/:id')
  @RequireAnyPermissions(
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.MANAGE_GRADEBOOK,
  )
  removeAssessment(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.gradebookService.removeAssessment(user, id);
  }

  @Get('assessments/:id/grid')
  @RequireAnyPermissions(
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.VIEW_GRADEBOOK,
    PermissionKeys.MANAGE_GRADEBOOK,
  )
  getScoreGrid(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.gradebookService.getScoreGrid(user, id);
  }

  @Post('assessments/:id/scores')
  @RequireAnyPermissions(
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.MANAGE_GRADEBOOK,
  )
  saveScores(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: SaveAssessmentScoresDto,
  ) {
    return this.gradebookService.saveScores(user, id, dto);
  }
}
