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
import { AcademicTermsService } from './academic-terms.service';
import { CreateAcademicTermDto } from './dto/create-academic-term.dto';
import { UpdateAcademicTermDto } from './dto/update-academic-term.dto';

@Controller('academic-terms')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AcademicTermsController {
  constructor(private readonly academicTermsService: AcademicTermsService) {}

  @Post()
  @RequirePermissions('manage_academic_terms')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateAcademicTermDto,
  ) {
    return this.academicTermsService.create(user.schoolId, dto);
  }

  @Get()
  @RequireAnyPermissions('view_academics', 'manage_academic_terms')
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query('academicYearId') academicYearId?: string,
  ) {
    return this.academicTermsService.findAll(user.schoolId, academicYearId);
  }

  @Get(':id')
  @RequireAnyPermissions('view_academics', 'manage_academic_terms')
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.academicTermsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('manage_academic_terms')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateAcademicTermDto,
  ) {
    return this.academicTermsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_academic_terms')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.academicTermsService.remove(user.schoolId, id);
  }
}
