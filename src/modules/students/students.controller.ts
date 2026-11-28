import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  ParseUUIDPipe,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { StudentsService } from './students.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';
import { PaginationQueryDto } from '../../common/dtos/pagination.dto';
import { PermissionKeys } from '../roles/permission-keys';
import { AdmissionNumberService } from './services/admission-number.service';
import { UpdateAdmissionNumberSettingsDto } from './dto/update-admission-number-settings.dto';
import { RequireAnyPermissions } from '../auth/permissions.decorator';

@Controller('students')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudentsController {
  constructor(
    private readonly studentsService: StudentsService,
    private readonly admissionNumberService: AdmissionNumberService,
  ) {}

  @Get('admission-number/settings')
  @RequireAnyPermissions(
    PermissionKeys.CREATE_STUDENT,
    PermissionKeys.EDIT_STUDENTS,
    PermissionKeys.MANAGE_ACADEMIC_YEARS,
  )
  getAdmissionNumberSettings(@CurrentUserDecorator() user: CurrentUser) {
    return this.admissionNumberService.getSettings(user.schoolId);
  }

  @Patch('admission-number/settings')
  @RequireAnyPermissions(
    PermissionKeys.CREATE_STUDENT,
    PermissionKeys.EDIT_STUDENTS,
    PermissionKeys.MANAGE_ACADEMIC_YEARS,
  )
  updateAdmissionNumberSettings(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: UpdateAdmissionNumberSettingsDto,
  ) {
    return this.admissionNumberService.upsertSettings(user.schoolId, dto);
  }

  @Post('admission-number/generate')
  @RequirePermissions(PermissionKeys.CREATE_STUDENT)
  generateAdmissionNumber(@CurrentUserDecorator() user: CurrentUser) {
    return this.admissionNumberService.generate(user.schoolId);
  }

  @Post()
  @RequirePermissions(PermissionKeys.CREATE_STUDENT)
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() createStudentDto: CreateStudentDto,
  ) {
    return this.studentsService.create(user.schoolId, createStudentDto);
  }

  @Get()
  @RequirePermissions(PermissionKeys.VIEW_STUDENTS)
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() pagination: PaginationQueryDto,
  ) {
    return this.studentsService.findAll(user.schoolId, pagination);
  }

  @Get(':id')
  @RequirePermissions(PermissionKeys.VIEW_STUDENTS)
  findOne(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.studentsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions(PermissionKeys.EDIT_STUDENTS)
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() updateStudentDto: UpdateStudentDto,
  ) {
    return this.studentsService.update(user.schoolId, id, updateStudentDto);
  }

  @Delete(':id')
  @RequirePermissions(PermissionKeys.DELETE_STUDENTS)
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.studentsService.remove(user.schoolId, id);
  }
}
