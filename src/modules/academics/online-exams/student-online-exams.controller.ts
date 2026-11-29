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
import { buildSebContext } from './seb/seb-verification';
import { SebService } from './seb/seb.service';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * Student exam-taking API. For exams that require Safe Exam Browser, every
 * attempt endpoint (start, read, answer, submit, events) verifies the SEB
 * key hashes carried by the request.
 */
@Controller('student')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions(PermissionKeys.TAKE_ONLINE_EXAMS)
export class StudentOnlineExamsController {
  constructor(
    private readonly attempts: OnlineExamAttemptsService,
    private readonly seb: SebService,
  ) {}

  private meta(req: Request): RequestMeta {
    return {
      ip: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
      seb: buildSebContext(req, this.seb.publicApiUrl),
    };
  }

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
    return this.attempts.startAttempt(user, examId, this.meta(req));
  }

  /** Returns a short-lived sebs:// link that opens the exam in SEB. */
  @Post('online-exams/:examId/seb-launch')
  @HttpCode(HttpStatus.OK)
  sebLaunch(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('examId', uuid) examId: string,
    @Req() req: Request,
  ) {
    return this.attempts.createSebLaunch(
      user,
      examId,
      `${req.protocol}://${req.get('host') ?? 'localhost'}`,
    );
  }

  @Get('exam-attempts/:attemptId')
  getAttempt(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
    @Req() req: Request,
  ) {
    return this.attempts.getAttempt(user, attemptId, this.meta(req));
  }

  @Get('exam-attempts/:attemptId/status')
  status(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
    @Req() req: Request,
  ) {
    return this.attempts.getAttemptStatus(user, attemptId, this.meta(req));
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
      this.meta(req),
    );
  }

  @Post('exam-attempts/:attemptId/submit')
  @HttpCode(HttpStatus.OK)
  submit(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
    @Req() req: Request,
  ) {
    return this.attempts.submit(user, attemptId, this.meta(req));
  }

  @Post('exam-attempts/:attemptId/events')
  @HttpCode(HttpStatus.OK)
  recordEvent(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
    @Body() dto: AttemptEventDto,
    @Req() req: Request,
  ) {
    return this.attempts.recordEvent(user, attemptId, dto, this.meta(req));
  }

  @Get('exam-attempts/:attemptId/result')
  result(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('attemptId', uuid) attemptId: string,
  ) {
    return this.attempts.getResult(user, attemptId);
  }
}
