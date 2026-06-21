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
import { SubjectsService } from './subjects.service';
import { CreateSubjectDto } from './dto/create-subject.dto';
import { UpdateSubjectDto } from './dto/update-subject.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import {
  RequireAnyPermissions,
  RequirePermissions,
} from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../../common/dtos/pagination.dto';

@Controller('subjects')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SubjectsController {
  constructor(private readonly subjectsService: SubjectsService) {}

  @Post()
  @RequirePermissions('manage_subjects')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateSubjectDto,
  ) {
    return this.subjectsService.create(user.schoolId, dto);
  }

  @Get()
  @RequireAnyPermissions('view_academics', 'manage_subjects')
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.subjectsService.findAll(user.schoolId, query);
  }

  @Get(':id')
  @RequireAnyPermissions('view_academics', 'manage_subjects')
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.subjectsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('manage_subjects')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateSubjectDto,
  ) {
    return this.subjectsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_subjects')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.subjectsService.remove(user.schoolId, id);
  }
}
