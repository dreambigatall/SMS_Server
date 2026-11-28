import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequireAnyPermissions } from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import {
  CreateOnlineExamDto,
  GradeAttemptDto,
  OnlineExamsQueryDto,
  ReplaceOnlineExamQuestionsDto,
  UpdateOnlineExamDto,
  UpdateOnlineExamStatusDto,
} from './dto/online-exam.dto';
import { OnlineExamsService } from './services/online-exams.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Staff authoring and results. Teachers see only exams they created. */
@Controller('online-exams')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermissions(
  PermissionKeys.MANAGE_ONLINE_EXAMS,
  PermissionKeys.AUTHOR_ONLINE_EXAMS,
)
export class OnlineExamsController {
  constructor(private readonly exams: OnlineExamsService) {}

  @Get()
  list(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: OnlineExamsQueryDto,
  ) {
    return this.exams.list(user, query);
  }

  @Post()
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateOnlineExamDto,
  ) {
    return this.exams.create(user, dto);
  }

  @Get(':id')
  getDetail(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.exams.getDetail(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateOnlineExamDto,
  ) {
    return this.exams.update(user, id, dto);
  }

  @Put(':id/questions')
  replaceQuestions(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: ReplaceOnlineExamQuestionsDto,
  ) {
    return this.exams.replaceQuestions(user, id, dto);
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateOnlineExamStatusDto,
  ) {
    return this.exams.updateStatus(user, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.exams.remove(user, id);
  }

  @Get(':id/attempts')
  listAttempts(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.exams.listAttempts(user, id);
  }

  @Get(':id/attempts/:attemptId')
  getAttempt(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Param('attemptId', uuid) attemptId: string,
  ) {
    return this.exams.getAttemptDetail(user, id, attemptId);
  }

  @Patch(':id/attempts/:attemptId/grades')
  grade(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Param('attemptId', uuid) attemptId: string,
    @Body() dto: GradeAttemptDto,
  ) {
    return this.exams.gradeAttempt(user, id, attemptId, dto);
  }
}
