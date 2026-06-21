import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ResultComponentType } from '../enums/result-component-type.enum';

export class CreateResultFormulaComponentDto {
  @IsEnum(ResultComponentType)
  componentType!: ResultComponentType;

  @IsOptional()
  @IsUUID('4')
  examPeriodId?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  weightPercent!: number;

  @Type(() => Number)
  @IsNumber()
  sortOrder!: number;
}

export class CreateResultFormulaDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsOptional()
  @IsUUID('4')
  classLevelId?: string;

  @IsOptional()
  @IsUUID('4')
  subjectId?: string;

  @IsUUID('4')
  gradingScaleId!: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateResultFormulaComponentDto)
  components!: CreateResultFormulaComponentDto[];
}
