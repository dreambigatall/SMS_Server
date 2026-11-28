import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateClassLevelDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  name!: string;
}
