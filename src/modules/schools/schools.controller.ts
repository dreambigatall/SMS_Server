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
import { SchoolsService } from './schools.service';
import { CreateSchoolDto } from './dto/create-school.dto';
import { UpdateSchoolDto } from './dto/update-school.dto';
import { UpdateSchoolStatusDto } from './dto/update-school.dto';
import { PlatformAdminGuard } from '../auth/guards/platform-admin.guard';

@Controller('schools')
export class SchoolsController {
  constructor(private readonly schoolsService: SchoolsService) {}

  @Post()
  create(@Body() createSchoolDto: CreateSchoolDto) {
    return this.schoolsService.create(createSchoolDto);
  }

  @Get()
  @UseGuards(PlatformAdminGuard)
  findAll() {
    return this.schoolsService.findAll();
  }

  @Get(':id')
  @UseGuards(PlatformAdminGuard)
  findOne(@Param('id') id: string) {
    return this.schoolsService.findOne(id);
  }

  @Patch(':id')
  @UseGuards(PlatformAdminGuard)
  update(@Param('id') id: string, @Body() updateSchoolDto: UpdateSchoolDto) {
    return this.schoolsService.update(id, updateSchoolDto);
  }

  // Phase 3 (Platform Approval) endpoint.
  @Patch(':id/status')
  @UseGuards(PlatformAdminGuard)
  updateStatus(@Param('id') id: string, @Body() dto: UpdateSchoolStatusDto) {
    return this.schoolsService.updateStatus(id, dto.status);
  }

  @Delete(':id')
  @UseGuards(PlatformAdminGuard)
  remove(@Param('id') id: string) {
    return this.schoolsService.remove(id);
  }
}
