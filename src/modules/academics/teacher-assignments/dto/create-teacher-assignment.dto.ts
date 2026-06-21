import { IsEnum, IsNotEmpty, IsOptional, IsUUID } from 'class-validator';
import { TeacherAssignmentRole } from '../../enums/teacher-assignment-role.enum';

export class CreateTeacherAssignmentDto {
  @IsUUID()
  @IsNotEmpty()
  teacherId!: string;

  @IsUUID()
  @IsNotEmpty()
  subjectId!: string;

  @IsUUID()
  @IsNotEmpty()
  sectionId!: string;

  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @IsUUID()
  @IsOptional()
  academicTermId?: string;

  @IsEnum(TeacherAssignmentRole)
  @IsOptional()
  role?: TeacherAssignmentRole;
}
