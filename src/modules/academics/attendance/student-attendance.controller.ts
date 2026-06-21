import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequireAnyPermissions } from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { SaveStudentAttendanceDto } from './dto/save-student-attendance.dto';
import { MarkAllPresentDto } from './dto/mark-all-present.dto';
import { LockStudentAttendanceDto } from './dto/lock-student-attendance.dto';
import {
  AttendanceAuditQueryDto,
  SectionAttendanceReportQueryDto,
  StudentAttendanceReportQueryDto,
} from './dto/attendance-report-query.dto';
import {
  MyAttendanceSectionsQueryDto,
  StudentAttendanceQueryDto,
} from './dto/student-attendance-query.dto';
import { StudentAttendanceService } from './student-attendance.service';

@Controller('attendance/student')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudentAttendanceController {
  constructor(
    private readonly studentAttendanceService: StudentAttendanceService,
  ) {}

  @Get('my-sections')
  @RequireAnyPermissions(
    'take_attendance',
    'view_attendance',
    'manage_attendance',
  )
  findMySections(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: MyAttendanceSectionsQueryDto,
  ) {
    return this.studentAttendanceService.findMySections(
      user,
      query.academicYearId,
    );
  }

  @Get('sheet')
  @RequireAnyPermissions(
    'take_attendance',
    'view_attendance',
    'manage_attendance',
  )
  getSheet(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: StudentAttendanceQueryDto,
  ) {
    return this.studentAttendanceService.getSheet(user, query);
  }

  @Get('audit')
  @RequireAnyPermissions(
    'take_attendance',
    'view_attendance',
    'manage_attendance',
  )
  auditLogs(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: AttendanceAuditQueryDto,
  ) {
    return this.studentAttendanceService.auditLogs(user, query);
  }

  @Get('reports/section')
  @RequireAnyPermissions(
    'take_attendance',
    'view_attendance',
    'manage_attendance',
  )
  sectionReport(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: SectionAttendanceReportQueryDto,
  ) {
    return this.studentAttendanceService.sectionReport(user, query);
  }

  @Get('reports/student')
  @RequireAnyPermissions(
    'take_attendance',
    'view_attendance',
    'manage_attendance',
  )
  studentReport(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: StudentAttendanceReportQueryDto,
  ) {
    return this.studentAttendanceService.studentReport(user, query);
  }

  @Post('sheet/mark-all-present')
  @RequireAnyPermissions('take_attendance', 'manage_attendance')
  markAllPresent(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: MarkAllPresentDto,
  ) {
    return this.studentAttendanceService.markAllPresent(user, dto);
  }

  @Post('sheet')
  @RequireAnyPermissions('take_attendance', 'manage_attendance')
  save(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: SaveStudentAttendanceDto,
  ) {
    return this.studentAttendanceService.save(user, dto);
  }

  @Post('sheet/lock')
  @RequireAnyPermissions('manage_attendance')
  lock(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: LockStudentAttendanceDto,
  ) {
    return this.studentAttendanceService.lock(user, dto);
  }
}
