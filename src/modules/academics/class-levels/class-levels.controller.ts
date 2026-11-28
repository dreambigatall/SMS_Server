import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ClassLevelsService } from './class-levels.service';
import { CreateClassLevelDto } from './dto/create-class-level.dto';
import { UpdateClassLevelDto } from './dto/update-class-level.dto';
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

@Controller('class-levels')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ClassLevelsController {
  constructor(private readonly classLevelsService: ClassLevelsService) {}

  @Post()
  @RequirePermissions('manage_class_levels')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateClassLevelDto,
  ) {
    return this.classLevelsService.create(user.schoolId, dto);
  }

  @Get()
  @RequireAnyPermissions('view_academics', 'manage_class_levels')
  findAll(@CurrentUserDecorator() user: CurrentUser) {
    return this.classLevelsService.findAll(user.schoolId);
  }

  @Get(':id')
  @RequireAnyPermissions('view_academics', 'manage_class_levels')
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.classLevelsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('manage_class_levels')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateClassLevelDto,
  ) {
    return this.classLevelsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_class_levels')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.classLevelsService.remove(user.schoolId, id);
  }
}
