import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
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
  UpdateSebSettingsDto,
  GenerateSebConfigDto,
  ExtendAttemptDto,
  PushScoresDto,
  SetAccommodationDto,
} from './dto/online-exam.dto';
import { OnlineExamsService } from './services/online-exams.service';
import { OnlineExamIntegrationService } from './services/online-exam-integration.service';
import { QuestionBankService } from './services/question-bank.service';
import {
  ImportBankQuestionsDto,
  SaveExamQuestionsToBankDto,
} from './dto/question-bank.dto';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Staff authoring and results. Teachers see only exams they created. */
@Controller('online-exams')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermissions(
  PermissionKeys.MANAGE_ONLINE_EXAMS,
  PermissionKeys.AUTHOR_ONLINE_EXAMS,
)
export class OnlineExamsController {
  constructor(
    private readonly exams: OnlineExamsService,
    private readonly integration: OnlineExamIntegrationService,
    private readonly questionBank: QuestionBankService,
  ) {}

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

  /** Appends question-bank items to a draft exam. */
  @Post(':id/questions/import')
  @HttpCode(HttpStatus.OK)
  importQuestions(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: ImportBankQuestionsDto,
  ) {
    return this.questionBank.importIntoExam(user, id, dto);
  }

  /** Copies this exam's questions into the question bank. */
  @Post(':id/questions/save-to-bank')
  @HttpCode(HttpStatus.OK)
  saveQuestionsToBank(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: SaveExamQuestionsToBankDto,
  ) {
    return this.questionBank.saveExamToBank(user, id, dto);
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateOnlineExamStatusDto,
  ) {
    return this.exams.updateStatus(user, id, dto);
  }

  @Get(':id/seb')
  getSeb(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.exams.getSebSettings(user, id);
  }

  @Patch(':id/seb')
  updateSeb(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateSebSettingsDto,
  ) {
    return this.exams.updateSebSettings(user, id, dto);
  }

  /** Multipart upload, field name "file". .seb files are typically < 100 KB. */
  @Post(':id/seb/config-file')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 1024 * 1024, files: 1 } }),
  )
  uploadSebConfig(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.exams.uploadSebConfig(user, id, file);
  }

  /** Builds the .seb file on the server and registers its Config Key. */
  @Post(':id/seb/generate')
  @HttpCode(HttpStatus.OK)
  generateSebConfig(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: GenerateSebConfigDto,
    @Req() req: Request,
  ) {
    return this.exams.generateSebConfig(
      user,
      id,
      dto,
      `${req.protocol}://${req.get('host') ?? 'localhost'}`,
    );
  }

  @Get(':id/seb/config-file')
  async downloadSebConfig(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Res() res: Response,
  ) {
    const file = await this.exams.downloadSebConfig(user, id);
    res
      .status(200)
      .set({
        'Content-Type': 'application/seb',
        'Content-Disposition': `attachment; filename="${file.fileName.replace(/[^\w.-]+/g, '_')}"`,
        'Cache-Control': 'no-store',
      })
      .send(file.content);
  }

  @Delete(':id/seb/config-file')
  removeSebConfig(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.exams.removeSebConfig(user, id);
  }

  @Delete(':id')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.exams.remove(user, id);
  }

  /** Assigned students with extra time and attempt status. */
  @Get(':id/roster')
  roster(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.integration.getRoster(user, id);
  }

  @Put(':id/accommodations')
  setAccommodation(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: SetAccommodationDto,
  ) {
    return this.integration.setAccommodation(user, id, dto);
  }

  @Get(':id/score-links')
  scoreLinks(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.integration.listScoreLinks(user, id);
  }

  /** Copies scores into the gradebook or a formal exam period. */
  @Post(':id/push-scores')
  @HttpCode(HttpStatus.OK)
  pushScores(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: PushScoresDto,
  ) {
    return this.integration.pushScores(user, id, dto);
  }

  @Post(':id/attempts/:attemptId/extend')
  @HttpCode(HttpStatus.OK)
  extendAttempt(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Param('attemptId', uuid) attemptId: string,
    @Body() dto: ExtendAttemptDto,
  ) {
    return this.integration.extendAttempt(user, id, attemptId, dto);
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
