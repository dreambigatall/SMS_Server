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
import { TeacherAssignmentsService } from './teacher-assignments.service';
import { CreateTeacherAssignmentDto } from './dto/create-teacher-assignment.dto';
import { UpdateTeacherAssignmentDto } from './dto/update-teacher-assignment.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequirePermissions } from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { TeacherAssignmentsQueryDto } from './dto/teacher-assignments-query.dto';

@Controller('teacher-assignments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TeacherAssignmentsController {
  constructor(
    private readonly teacherAssignmentsService: TeacherAssignmentsService,
  ) {}

  /** Logged-in user’s teaching load (no extra permission; scoped by JWT). */
  @Get('me')
  findMine(@CurrentUserDecorator() user: CurrentUser) {
    return this.teacherAssignmentsService.findMine(user.schoolId, user.userId);
  }

  @Get()
  @RequirePermissions('manage_teacher_assignments')
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: TeacherAssignmentsQueryDto,
  ) {
    return this.teacherAssignmentsService.findAllForSchool(user.schoolId, query);
  }

  @Post()
  @RequirePermissions('manage_teacher_assignments')
  create(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateTeacherAssignmentDto,
  ) {
    return this.teacherAssignmentsService.create(user.schoolId, dto);
  }

  @Patch(':id')
  @RequirePermissions('manage_teacher_assignments')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateTeacherAssignmentDto,
  ) {
    return this.teacherAssignmentsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_teacher_assignments')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.teacherAssignmentsService.remove(user.schoolId, id);
  }
}
