import { IsOptional, IsUUID } from 'class-validator';

export class ReportCardPreviewQueryDto {
  @IsUUID('4')
  studentId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;
}
