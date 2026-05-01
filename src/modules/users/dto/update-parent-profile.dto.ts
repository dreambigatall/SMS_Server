import { IsString, IsOptional, MaxLength } from 'class-validator';

export class UpdateParentProfileDto {
  @IsString()
  @IsOptional()
  @MaxLength(100)
  occupation?: string;

  @IsString()
  @IsOptional()
  homeAddress?: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  nationalId?: string;
}
