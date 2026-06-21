import { IsOptional, IsUUID } from 'class-validator';

export class GradebookAssignmentsQueryDto {
  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;
}

export class AssessmentsQueryDto {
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
