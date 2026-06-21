import {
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
import { AssessmentType } from '../enums/assessment-type.enum';

export class CreateAssessmentDto {
  @IsUUID('4')
  sectionId!: string;

  @IsUUID('4')
  subjectId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsString()
  @MaxLength(120)
  title!: string;

  @IsEnum(AssessmentType)
  assessmentType!: AssessmentType;

  @IsDateString()
  assessmentDate!: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(100000)
  maxScore!: number;
}
