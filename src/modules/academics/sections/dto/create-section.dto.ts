import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateSectionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name!: string;

  @IsString()
  @IsOptional()
  @MaxLength(50)
  roomNumber?: string;

  @IsUUID()
  @IsNotEmpty()
  classLevelId!: string;

  @IsUUID()
  @IsOptional()
  streamId?: string;
}
