import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ExamPeriodStatus } from '../enums/exam-period-status.enum';

export class CreateExamPeriodDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(100000)
  maxScore!: number;

  @IsOptional()
  @IsEnum(ExamPeriodStatus)
  examStatus?: ExamPeriodStatus;

  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  sectionIds!: string[];
}
