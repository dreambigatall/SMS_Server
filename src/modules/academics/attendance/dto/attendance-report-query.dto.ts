import { IsDateString, IsOptional, IsUUID } from 'class-validator';

export class SectionAttendanceReportQueryDto {
  @IsUUID('4')
  sectionId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsDateString()
  dateFrom!: string;

  @IsDateString()
  dateTo!: string;
}

export class StudentAttendanceReportQueryDto {
  @IsUUID('4')
  studentId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsDateString()
  dateFrom!: string;

  @IsDateString()
  dateTo!: string;
}

export class AttendanceAuditQueryDto {
  @IsOptional()
  @IsUUID('4')
  sessionId?: string;

  @IsOptional()
  @IsUUID('4')
  sectionId?: string;

  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsOptional()
  @IsDateString()
  attendanceDate?: string;
}
