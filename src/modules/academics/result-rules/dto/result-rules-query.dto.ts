import { IsOptional, IsUUID } from 'class-validator';

export class ResultFormulasQueryDto {
  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsOptional()
  @IsUUID('4')
  classLevelId?: string;

  @IsOptional()
  @IsUUID('4')
  subjectId?: string;
}
