import {
  IsString,
  IsNotEmpty,
  MaxLength,
  IsDateString,
  IsOptional,
  IsUUID,
} from 'class-validator';

export class CreateStudentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  admissionNumber: string; // e.g., 'STU-2024-001'

  @IsDateString()
  @IsNotEmpty()
  dateOfBirth: string;

  @IsString()
  @IsOptional()
  @MaxLength(20)
  gender?: string; // 'Male', 'Female', 'Other'

  @IsDateString()
  @IsOptional()
  enrollmentDate?: string;

  @IsUUID('4')
  @IsOptional()
  entryAcademicYearId?: string;

  @IsUUID('4')
  @IsOptional()
  entryClassLevelId?: string;

  @IsUUID('4')
  @IsOptional()
  entryStreamId?: string;
}
