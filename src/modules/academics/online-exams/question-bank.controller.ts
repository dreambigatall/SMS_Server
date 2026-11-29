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
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import {
  CreateBankQuestionDto,
  QuestionBankQueryDto,
  UpdateBankQuestionDto,
} from './dto/question-bank.dto';
import { QuestionBankService } from './services/question-bank.service';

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
