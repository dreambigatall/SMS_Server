import { IsOptional, IsUUID } from 'class-validator';

export class PublishReportCardDto {
  @IsUUID('4')
  studentId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;
}
