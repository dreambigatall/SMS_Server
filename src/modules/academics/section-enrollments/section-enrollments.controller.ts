import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { SectionEnrollmentsService } from './section-enrollments.service';
import { BulkSectionEnrollmentDto } from './dto/bulk-section-enrollment.dto';
import { UnassignedStudentsQueryDto } from './dto/unassigned-students-query.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequirePermissions } from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';

@Controller('section-enrollments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SectionEnrollmentsController {
  constructor(
    private readonly sectionEnrollmentsService: SectionEnrollmentsService,
  ) {}

  @Post('bulk')
  @RequirePermissions('manage_enrollments')
  bulkEnroll(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: BulkSectionEnrollmentDto,
  ) {
    return this.sectionEnrollmentsService.bulkEnroll(user.schoolId, dto);
  }

  @Get()
  @RequirePermissions('manage_enrollments')
  findBySectionAndYear(
    @CurrentUserDecorator() user: CurrentUser,
    @Query('sectionId', new ParseUUIDPipe({ version: '4' }))
    sectionId: string,
    @Query('academicYearId', new ParseUUIDPipe({ version: '4' }))
    academicYearId: string,
  ) {
    if (!sectionId || !academicYearId) {
      throw new BadRequestException(
        'Query parameters sectionId and academicYearId are required',
      );
    }
    return this.sectionEnrollmentsService.findBySectionAndYear(
      user.schoolId,
      sectionId,
      academicYearId,
    );
  }

  @Get('unassigned-students')
  @RequirePermissions('manage_enrollments')
  findUnassignedStudents(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: UnassignedStudentsQueryDto,
  ) {
    return this.sectionEnrollmentsService.findUnassignedStudents(
      user.schoolId,
      query,
    );
  }

  @Delete(':id')
  @RequirePermissions('manage_enrollments')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.sectionEnrollmentsService.remove(user.schoolId, id);
  }
}
