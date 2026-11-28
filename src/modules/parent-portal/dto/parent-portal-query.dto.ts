import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class ParentAttendanceQueryDto {
  @IsUUID('4')
  academicYearId!: string;

  @IsDateString()
  dateFrom!: string;

  @IsDateString()
  dateTo!: string;
}

export class ParentReportCardsQueryDto {
  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;
}
