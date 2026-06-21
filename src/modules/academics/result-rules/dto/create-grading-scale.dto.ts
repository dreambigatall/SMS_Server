import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateGradingScaleBandDto {
  @IsString()
  @MaxLength(10)
  label!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  remark?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  minScore!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100000)
  maxScore!: number;

  @Type(() => Number)
  @IsNumber()
  sortOrder!: number;
}

export class CreateGradingScaleDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateGradingScaleBandDto)
  bands!: CreateGradingScaleBandDto[];
}
