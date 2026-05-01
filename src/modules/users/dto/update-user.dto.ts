import { IsEnum, IsNotEmpty } from 'class-validator';
import { RecordStatus } from '../../../common/enums/record-status.enum';

export class UpdateUserStatusDto {
  @IsEnum(RecordStatus)
  @IsNotEmpty()
  status!: RecordStatus; // e.g., changing from PENDING to ACTIVE
}

// Compatibility DTO used by the scaffold CRUD controller route.
export class UpdateUserDto extends UpdateUserStatusDto {}
