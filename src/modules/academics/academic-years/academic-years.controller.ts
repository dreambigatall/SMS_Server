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
import { AcademicYearsService } from './academic-years.service';
import { CreateAcademicYearDto } from './dto/create-academic-year.dto';
import { UpdateAcademicYearDto } from './dto/update-academic-year.dto';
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

@Controller('academic-years')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AcademicYearsController {
  constructor(private readonly academicYearsService: AcademicYearsService) {}

  @Post()
  @RequirePermissions('manage_academic_years')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateAcademicYearDto,
  ) {
    return this.academicYearsService.create(user.schoolId, dto);
  }

  @Get()
  @RequireAnyPermissions('view_academics', 'manage_academic_years')
  findAll(@CurrentUserDecorator() user: CurrentUser) {
    return this.academicYearsService.findAll(user.schoolId);
  }

  @Get(':id')
  @RequireAnyPermissions('view_academics', 'manage_academic_years')
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.academicYearsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('manage_academic_years')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateAcademicYearDto,
  ) {
    return this.academicYearsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_academic_years')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.academicYearsService.remove(user.schoolId, id);
  }
}
