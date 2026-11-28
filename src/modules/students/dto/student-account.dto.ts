import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { RecordStatus } from '../../../common/enums/record-status.enum';

export const STUDENT_ACCOUNT_BULK_LIMIT = 100;

export class CreateStudentAccountDto {
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  /** Omit to have the server generate a temporary password. */
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  @Matches(/(?=.*[A-Za-z])(?=.*\d)/, {
    message: 'password must contain at least one letter and one number',
  })
  password?: string;

  /** Defaults to true: the student must pick a new password on first login. */
  @IsOptional()
  @IsBoolean()
  mustChangePassword?: boolean;
}

export class BulkCreateStudentAccountsDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STUDENT_ACCOUNT_BULK_LIMIT)
  @IsUUID('4', { each: true })
  studentIds?: string[];

  /** Creates accounts for every student enrolled in this section. */
  @IsOptional()
  @IsUUID('4')
  sectionId?: string;
}

export class UpdateStudentAccountStatusDto {
  @IsIn([RecordStatus.ACTIVE, RecordStatus.SUSPENDED, RecordStatus.REVOKED])
  status!: RecordStatus;
}
