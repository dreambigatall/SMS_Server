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
import { SectionsService } from './sections.service';
import { CreateSectionDto } from './dto/create-section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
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
import { SectionsQueryDto } from './dto/sections-query.dto';

@Controller('sections')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  @Post()
  @RequirePermissions('manage_sections')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateSectionDto,
  ) {
    return this.sectionsService.create(user.schoolId, dto);
  }

  @Get()
  @RequireAnyPermissions('view_academics', 'manage_sections')
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: SectionsQueryDto,
  ) {
    return this.sectionsService.findAll(user.schoolId, query);
  }

  @Get(':id')
  @RequireAnyPermissions('view_academics', 'manage_sections')
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.sectionsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('manage_sections')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.sectionsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_sections')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.sectionsService.remove(user.schoolId, id);
  }
}
