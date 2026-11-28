import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class LockStudentAttendanceDto {
  @IsUUID('4')
  sectionId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsDateString()
  attendanceDate!: string;
}
