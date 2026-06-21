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
import {
  RequireAnyPermissions,
  RequirePermissions,
} from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { AcademicStreamsService } from './academic-streams.service';
import { CreateAcademicStreamDto } from './dto/create-academic-stream.dto';
import { UpdateAcademicStreamDto } from './dto/update-academic-stream.dto';

@Controller('academic-streams')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AcademicStreamsController {
  constructor(
    private readonly academicStreamsService: AcademicStreamsService,
  ) {}

  @Post()
  @RequirePermissions('manage_class_levels')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateAcademicStreamDto,
  ) {
    return this.academicStreamsService.create(user.schoolId, dto);
  }

  @Get()
  @RequireAnyPermissions('view_academics', 'manage_class_levels')
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query('classLevelId') classLevelId?: string,
  ) {
    return this.academicStreamsService.findAll(user.schoolId, classLevelId);
  }

  @Get(':id')
  @RequireAnyPermissions('view_academics', 'manage_class_levels')
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.academicStreamsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('manage_class_levels')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateAcademicStreamDto,
  ) {
    return this.academicStreamsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_class_levels')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.academicStreamsService.remove(user.schoolId, id);
  }
}
