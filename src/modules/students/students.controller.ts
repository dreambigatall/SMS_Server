import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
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

@Controller('students')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Post()
  @RequirePermissions('create_student')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() createStudentDto: CreateStudentDto,
  ) {
    return this.studentsService.create(user.schoolId, createStudentDto);
  }

  @Get()
  @RequirePermissions('view_students')
  findAll(@CurrentUserDecorator() user: CurrentUser) {
    return this.studentsService.findAll(user.schoolId);
  }

  @Get(':id')
  @RequirePermissions('view_students')
  findOne(@CurrentUserDecorator() user: CurrentUser, @Param('id') id: string) {
    return this.studentsService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('edit_students')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id') id: string,
    @Body() updateStudentDto: UpdateStudentDto,
  ) {
    return this.studentsService.update(user.schoolId, id, updateStudentDto);
  }

  @Delete(':id')
  @RequirePermissions('edit_students')
  remove(@CurrentUserDecorator() user: CurrentUser, @Param('id') id: string) {
    return this.studentsService.remove(user.schoolId, id);
  }
}
