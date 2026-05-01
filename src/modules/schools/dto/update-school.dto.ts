import { PartialType } from '@nestjs/mapped-types';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { CreateSchoolDto } from './create-school.dto';

// General-purpose update DTO used by the standard CRUD controller route.
export class UpdateSchoolDto extends PartialType(CreateSchoolDto) {}

// Purpose-specific status update DTO (used for approval flows in later phases).
export class UpdateSchoolStatusDto {
  @IsEnum(RecordStatus)
  @IsNotEmpty()
  status!: RecordStatus;
}
