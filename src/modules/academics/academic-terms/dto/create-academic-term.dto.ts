import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { AcademicTermType } from '../../enums/academic-term-type.enum';

export class CreateAcademicTermDto {
  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name!: string;

  @IsEnum(AcademicTermType)
  @IsOptional()
  type?: AcademicTermType;

  @IsString()
  @IsOptional()
  @MaxLength(30)
  code?: string;

  @IsInt()
  @Min(1)
  @IsOptional()
  sortOrder?: number;

  @IsDateString()
  @IsNotEmpty()
  startDate!: string;

  @IsDateString()
  @IsNotEmpty()
  endDate!: string;

  @IsBoolean()
  @IsOptional()
  isCurrent?: boolean;
}
