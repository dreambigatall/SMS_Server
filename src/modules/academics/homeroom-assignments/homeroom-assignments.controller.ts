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
import { RequirePermissions } from '../../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { AssignHomeroomDto } from './dto/assign-homeroom.dto';
import { UpdateHomeroomAssignmentDto } from './dto/update-homeroom-assignment.dto';
import { HomeroomAssignmentsService } from './homeroom-assignments.service';
import { PaginationQueryDto } from '../../../common/dtos/pagination.dto';

@Controller('homeroom-assignments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class HomeroomAssignmentsController {
  constructor(
    private readonly homeroomAssignmentsService: HomeroomAssignmentsService,
  ) {}

  @Get('me')
  findMine(@CurrentUserDecorator() user: CurrentUser) {
    return this.homeroomAssignmentsService.findMine(user.schoolId, user.userId);
  }

  @Get()
  @RequirePermissions('manage_teacher_assignments')
  findAll(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.homeroomAssignmentsService.findAllForSchool(
      user.schoolId,
      query,
    );
  }

  @Post()
  @RequirePermissions('manage_teacher_assignments')
  assign(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: AssignHomeroomDto,
  ) {
    return this.homeroomAssignmentsService.assign(user.schoolId, dto);
  }

  @Patch(':id')
  @RequirePermissions('manage_teacher_assignments')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateHomeroomAssignmentDto,
  ) {
    return this.homeroomAssignmentsService.update(user.schoolId, id, dto);
  }

  @Delete(':id')
  @RequirePermissions('manage_teacher_assignments')
  remove(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.homeroomAssignmentsService.remove(user.schoolId, id);
  }
}
