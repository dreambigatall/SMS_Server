import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { StudentAttendanceStatus } from '../enums/student-attendance-status.enum';

export class SaveStudentAttendanceRecordDto {
  @IsUUID('4')
  studentId!: string;

  @IsEnum(StudentAttendanceStatus)
  attendanceStatus!: StudentAttendanceStatus;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class SaveStudentAttendanceDto {
  @IsUUID('4')
  sectionId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsDateString()
  attendanceDate!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => SaveStudentAttendanceRecordDto)
  records!: SaveStudentAttendanceRecordDto[];
}
