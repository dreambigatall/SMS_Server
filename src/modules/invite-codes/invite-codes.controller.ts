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
import { InviteCodesService } from './invite-codes.service';
import { CreateInviteCodeDto } from './dto/create-invite-code.dto';
import { UpdateInviteCodeDto } from './dto/update-invite-code.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { RequirePermissions } from '../auth/permissions.decorator';
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../auth/decorators/current-user.decorator';

@Controller('invite-codes')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class InviteCodesController {
  constructor(private readonly inviteCodesService: InviteCodesService) {}

  // Phase 5: generate an invite code tied to role + profile type.
  @Post('generate')
  @RequirePermissions('generate_invite_codes')
  generate(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateInviteCodeDto,
  ) {
    return this.inviteCodesService.generate(user.schoolId, user.userId, dto);
  }

  @Get()
  @RequirePermissions('generate_invite_codes')
  findAll(@CurrentUserDecorator() user: CurrentUser) {
    return this.inviteCodesService.findAll(user.schoolId);
  }

  @Get(':id')
  @RequirePermissions('generate_invite_codes')
  findOne(@CurrentUserDecorator() user: CurrentUser, @Param('id') id: string) {
    return this.inviteCodesService.findOne(user.schoolId, id);
  }

  @Patch(':id')
  @RequirePermissions('generate_invite_codes')
  update(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id') id: string,
    @Body() updateInviteCodeDto: UpdateInviteCodeDto,
  ) {
    return this.inviteCodesService.update(
      user.schoolId,
      id,
      updateInviteCodeDto,
    );
  }

  @Delete(':id')
  @RequirePermissions('generate_invite_codes')
  remove(@CurrentUserDecorator() user: CurrentUser, @Param('id') id: string) {
    return this.inviteCodesService.remove(user.schoolId, id);
  }
}
