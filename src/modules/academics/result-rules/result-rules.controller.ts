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
import {
  CurrentUser as CurrentUserDecorator,
  CurrentUser,
} from '../../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import {
  RequireAnyPermissions,
  RequirePermissions,
} from '../../auth/permissions.decorator';
import { PermissionKeys } from '../../roles/permission-keys';
import { CreateGradingScaleDto } from './dto/create-grading-scale.dto';
import { CreateResultFormulaDto } from './dto/create-result-formula.dto';
import { ResultFormulasQueryDto } from './dto/result-rules-query.dto';
import { UpdateGradingScaleDto } from './dto/update-grading-scale.dto';
import { UpdateResultFormulaDto } from './dto/update-result-formula.dto';
import { ResultRulesService } from './result-rules.service';

@Controller('academic-result-rules')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ResultRulesController {
  constructor(private readonly resultRulesService: ResultRulesService) {}

  @Get('grading-scales')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_RESULT_RULES,
    PermissionKeys.VIEW_RESULT_RULES,
  )
  findGradingScales(@CurrentUserDecorator() user: CurrentUser) {
    return this.resultRulesService.findGradingScales(user);
  }

  @Post('grading-scales')
  @RequirePermissions(PermissionKeys.MANAGE_RESULT_RULES)
  createGradingScale(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateGradingScaleDto,
  ) {
    return this.resultRulesService.createGradingScale(user, dto);
  }

  @Patch('grading-scales/:id')
  @RequirePermissions(PermissionKeys.MANAGE_RESULT_RULES)
  updateGradingScale(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateGradingScaleDto,
  ) {
    return this.resultRulesService.updateGradingScale(user, id, dto);
  }

  @Delete('grading-scales/:id')
  @RequirePermissions(PermissionKeys.MANAGE_RESULT_RULES)
  removeGradingScale(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.resultRulesService.removeGradingScale(user, id);
  }

  @Get('formulas')
  @RequireAnyPermissions(
    PermissionKeys.MANAGE_RESULT_RULES,
    PermissionKeys.VIEW_RESULT_RULES,
  )
  findFormulas(
    @CurrentUserDecorator() user: CurrentUser,
    @Query() query: ResultFormulasQueryDto,
  ) {
    return this.resultRulesService.findFormulas(user, query);
  }

  @Post('formulas')
  @RequirePermissions(PermissionKeys.MANAGE_RESULT_RULES)
  createFormula(
    @CurrentUserDecorator() user: CurrentUser,
    @Body() dto: CreateResultFormulaDto,
  ) {
    return this.resultRulesService.createFormula(user, dto);
  }

  @Patch('formulas/:id')
  @RequirePermissions(PermissionKeys.MANAGE_RESULT_RULES)
  updateFormula(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateResultFormulaDto,
  ) {
    return this.resultRulesService.updateFormula(user, id, dto);
  }

  @Delete('formulas/:id')
  @RequirePermissions(PermissionKeys.MANAGE_RESULT_RULES)
  removeFormula(
    @CurrentUserDecorator() user: CurrentUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.resultRulesService.removeFormula(user, id);
  }
}
