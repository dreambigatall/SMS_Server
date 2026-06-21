import { IsBoolean, IsOptional, IsUUID } from 'class-validator';

export class BulkPublishReportCardsDto {
  @IsUUID('4')
  sectionId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsOptional()
  @IsBoolean()
  skipIncomplete?: boolean;
}
