import { IsString, IsOptional, IsDateString, MaxLength } from 'class-validator';

export class UpdateStaffProfileDto {
  @IsString()
  @IsOptional()
  @MaxLength(50)
  employeeId?: string; // Admin can update the auto-generated temporary ID

  @IsString()
  @IsOptional()
  @MaxLength(100)
  department?: string; // e.g., 'Mathematics', 'Science'

  @IsString()
  @IsOptional()
  @MaxLength(100)
  designation?: string; // e.g., 'Head of Department'

  @IsString()
  @IsOptional()
  qualifications?: string; // e.g., 'BSc Mathematics, Masters in Education'

  @IsDateString()
  @IsOptional()
  joiningDate?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  salaryGrade?: string;
}
