import {
  IsUUID,
  IsEnum,
  IsNotEmpty,
  IsInt,
  Min,
  IsOptional,
  IsDateString,
  IsArray,
  ArrayNotEmpty,
} from 'class-validator';
import { ProfileType } from '../../../common/enums/profile-type.enum';

// NOTE: This DTO is used by the current controller/service scaffolding as "CreateInviteCodeDto".
// We'll keep a backwards-compatible alias while we flesh out the feature endpoints in Phase 5.
export class CreateInviteCodeDto {
  @IsUUID()
  @IsOptional()
  roleId?: string; // Backward-compatible primary role.

  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  @IsOptional()
  roleIds?: string[]; // Preferred: one or more existing roles this invite grants.

  @IsEnum(ProfileType)
  @IsNotEmpty()
  profileType: ProfileType; // STAFF or PARENT

  @IsInt()
  @Min(1)
  @IsOptional()
  maxUses?: number = 1; // Default is 1

  @IsDateString()
  @IsOptional()
  expiresAt?: string; // Optional expiration date

  @IsUUID()
  @IsOptional()
  linkedStudentId?: string; // REQUIRED if profileType is PARENT, otherwise null
}

// Backwards/forward compatibility with earlier naming in docs.
export type GenerateCodeDto = CreateInviteCodeDto;
