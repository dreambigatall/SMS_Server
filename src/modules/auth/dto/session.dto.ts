import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RefreshSessionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  refreshToken!: string;
}

export class LogoutDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  refreshToken!: string;
}

export class StudentLoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  schoolCode!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  admissionNumber!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password!: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  currentPassword!: string;

  // bcrypt ignores bytes past 72, so cap the length there.
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'newPassword must contain at least one letter and one number',
  })
  newPassword!: string;
}
