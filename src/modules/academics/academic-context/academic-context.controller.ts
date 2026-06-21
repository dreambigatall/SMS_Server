import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import { RequireAnyPermissions } from '../../auth/permissions.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import { AcademicContextService } from './academic-context.service';

@Controller('academics')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AcademicContextController {
  constructor(
    private readonly academicContextService: AcademicContextService,
  ) {}

  @Get('current')
  @RequireAnyPermissions(
    PermissionKeys.VIEW_ACADEMICS,
    PermissionKeys.MANAGE_ACADEMIC_YEARS,
    PermissionKeys.MANAGE_SECTIONS,
    PermissionKeys.MANAGE_TEACHER_ASSIGNMENTS,
    PermissionKeys.MANAGE_ENROLLMENTS,
    PermissionKeys.TAKE_ATTENDANCE,
    PermissionKeys.VIEW_ATTENDANCE,
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.VIEW_GRADEBOOK,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
    PermissionKeys.VIEW_RESULT_RULES,
  )
  current(@CurrentUserDecorator() user: CurrentUser) {
    return this.academicContextService.current(user.schoolId);
  }

  @Get('onboarding/checklist')
  @RequireAnyPermissions(
    PermissionKeys.VIEW_ACADEMICS,
    PermissionKeys.MANAGE_ACADEMIC_YEARS,
    PermissionKeys.MANAGE_CLASS_LEVELS,
  )
  onboardingChecklist(@CurrentUserDecorator() user: CurrentUser) {
    return this.academicContextService.onboardingChecklist(user.schoolId);
  }

  @Get('structure/tree')
  @RequireAnyPermissions(
    PermissionKeys.VIEW_ACADEMICS,
    PermissionKeys.MANAGE_ACADEMIC_YEARS,
    PermissionKeys.MANAGE_SECTIONS,
    PermissionKeys.MANAGE_TEACHER_ASSIGNMENTS,
    PermissionKeys.MANAGE_ENROLLMENTS,
    PermissionKeys.TAKE_ATTENDANCE,
    PermissionKeys.VIEW_ATTENDANCE,
    PermissionKeys.ENTER_GRADES,
    PermissionKeys.VIEW_GRADEBOOK,
    PermissionKeys.ENTER_EXAM_SCORES,
    PermissionKeys.VIEW_EXAM_SCORES,
    PermissionKeys.VIEW_RESULT_RULES,
  )
  structureTree(@CurrentUserDecorator() user: CurrentUser) {
    return this.academicContextService.structureTree(user.schoolId);
  }
}
