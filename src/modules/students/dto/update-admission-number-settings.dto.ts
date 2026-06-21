import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  AdmissionNumberResetPolicy,
  AdmissionNumberYearMode,
} from '../entities/admission-number-setting.entity';

export class UpdateAdmissionNumberSettingsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9]+$/, {
    message: 'prefix can contain letters and numbers only',
  })
  prefix!: string;

  @IsString()
  @MaxLength(3)
  separator!: string;

  @IsEnum(AdmissionNumberYearMode)
  yearMode!: AdmissionNumberYearMode;

  @IsInt()
  @Min(1)
  @Max(10)
  sequencePadding!: number;

  @IsEnum(AdmissionNumberResetPolicy)
  resetPolicy!: AdmissionNumberResetPolicy;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999999999)
  nextSequence?: number;
}
