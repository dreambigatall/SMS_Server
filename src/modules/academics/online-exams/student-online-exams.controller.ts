import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequirePermissions } from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import { AttemptEventDto, SaveAnswerDto } from './dto/online-exam.dto';
import {
  OnlineExamAttemptsService,
  RequestMeta,
} from './services/online-exam-attempts.service';

const uuid = new ParseUUIDPipe({ version: '4' });

function meta(req: Request): RequestMeta {
  return { ip: req.ip ?? null, userAgent: req.get('user-agent') ?? null };
}

/**
 * Student exam-taking API. Phase 3 adds the Safe Exam Browser guard to the
 * attempt endpoints below.
 */
@Controller('student')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PermissionKeys.TAKE_ONLINE_EXAMS)
export class StudentOnlineExamsController {
  constructor(private readonly attempts: OnlineExamAttemptsService) {}

  @Get('online-exams')
  list(@CurrentUserDecorator() user: CurrentUser) {
    return this.attempts.listForStudent(user);
  }

  @Post('online-exams/:examId/attempts')
  start(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('examId', uuid) examId: string,
    @Req() req: Request,
  ) {
    return this.attempts.startAttempt(user, examId, meta(req));
  }

  @Get('exam-attempts/:attemptId')
  getAttempt(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
  ) {
    return this.attempts.getAttempt(user, attemptId);
  }

  @Put('exam-attempts/:attemptId/answers/:questionId')
  saveAnswer(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
    @Param('questionId', uuid) questionId: string,
    @Body() dto: SaveAnswerDto,
    @Req() req: Request,
  ) {
    return this.attempts.saveAnswer(
      user,
      attemptId,
      questionId,
      dto,
      meta(req),
    );
  }

  @Post('exam-attempts/:attemptId/submit')
  @HttpCode(HttpStatus.OK)
  submit(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
  ) {
    return this.attempts.submit(user, attemptId);
  }

  @Post('exam-attempts/:attemptId/events')
  @HttpCode(HttpStatus.OK)
  recordEvent(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
    @Body() dto: AttemptEventDto,
    @Req() req: Request,
  ) {
    return this.attempts.recordEvent(user, attemptId, dto, meta(req));
  }

  @Get('exam-attempts/:attemptId/result')
  result(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
  ) {
    return this.attempts.getResult(user, attemptId);
  }
}
