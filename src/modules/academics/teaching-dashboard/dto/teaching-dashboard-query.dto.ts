import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class TeachingDashboardQueryDto {
  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;
}
