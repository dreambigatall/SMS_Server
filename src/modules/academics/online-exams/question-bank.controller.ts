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
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequireAnyPermissions } from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import {
  CreateBankQuestionDto,
  ImportQuestionsDto,
  QuestionBankQueryDto,
  UpdateBankQuestionDto,
} from './dto/question-bank.dto';
import { QuestionBankService } from './services/question-bank.service';
import { IMPORT_MAX_FILE_BYTES } from './services/question-import';

const uuid = new ParseUUIDPipe({ version: '4' });

@Controller('question-bank')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequireAnyPermissions(
  PermissionKeys.MANAGE_ONLINE_EXAMS,
  PermissionKeys.AUTHOR_ONLINE_EXAMS,
)
export class QuestionBankController {
  constructor(private readonly bank: QuestionBankService) {}

  @Get()
  list(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: QuestionBankQueryDto,
  ) {
    return this.bank.list(user, query);
  }

  @Get('tags')
  tags(
    @CurrentUserDecorator() user: CurrentUser,
    @Query('subjectId') subjectId?: string,
  ) {
    return this.bank.tags(
      user,
      subjectId && /^[0-9a-f-]{36}$/i.test(subjectId) ? subjectId : undefined,
    );
  }

  // ---- Excel import: template → preview (saves nothing) → import

  @Get('import/template')
  async importTemplate(@Res() res: Response) {
    const file = await this.bank.importTemplate();
    res
      .status(200)
      .set({
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition':
          'attachment; filename="question-bank-template.xlsx"',
        'Cache-Control': 'no-store',
      })
      .send(file);
  }

  /** multipart: file (.xlsx), optional subjectId to flag duplicates. */
  @Post('import/preview')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: IMPORT_MAX_FILE_BYTES, files: 1 },
    }),
  )
  previewImport(
    @CurrentUserDecorator() user: CurrentUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('subjectId') subjectId?: string,
  ) {
    return this.bank.previewImport(
      user,
      subjectId && /^[0-9a-f-]{36}$/i.test(subjectId) ? subjectId : undefined,
      file,
    );
  }

  @Post('import')
  importQuestions(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: ImportQuestionsDto,
  ) {
    return this.bank.importQuestions(user, dto);
  }

  @Post()
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateBankQuestionDto,
  ) {
    return this.bank.create(user, dto);
  }

  @Patch(':id')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateBankQuestionDto,
  ) {
    return this.bank.update(user, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', uuid) id: string,
  ) {
    return this.bank.remove(user, id);
  }
}
