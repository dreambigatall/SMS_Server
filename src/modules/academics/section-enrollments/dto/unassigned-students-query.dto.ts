import { IsOptional, IsUUID } from 'class-validator';

export class UnassignedStudentsQueryDto {
  @IsUUID('4')
  academicYearId!: string;

  @IsUUID('4')
  classLevelId!: string;

  @IsOptional()
  @IsUUID('4')
  streamId?: string;
}
