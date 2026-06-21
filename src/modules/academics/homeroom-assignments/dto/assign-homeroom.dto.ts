import { IsNotEmpty, IsOptional, IsUUID } from 'class-validator';

export class AssignHomeroomDto {
  @IsUUID()
  @IsNotEmpty()
  teacherId!: string;

  @IsUUID()
  @IsNotEmpty()
  sectionId!: string;

  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @IsUUID()
  @IsOptional()
  academicTermId?: string;
}
