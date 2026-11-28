import { IsOptional, IsUUID } from 'class-validator';

export class ExamPeriodsQueryDto {
  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;
}

export class ExamAssignmentsQueryDto {
  @IsOptional()
  @IsUUID('4')
  examPeriodId?: string;

  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;
}

export class ExamScoreGridQueryDto {
  @IsUUID('4')
  sectionId!: string;

  @IsUUID('4')
  subjectId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;
}

export class ExamMissingScoresQueryDto {
  @IsOptional()
  @IsUUID('4')
  sectionId?: string;

  @IsOptional()
  @IsUUID('4')
  subjectId?: string;
}
