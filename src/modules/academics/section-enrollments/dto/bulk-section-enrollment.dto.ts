import {
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsUUID,
} from 'class-validator';

export class BulkSectionEnrollmentDto {
  @IsUUID()
  @IsNotEmpty()
  sectionId!: string;

  @IsUUID()
  @IsNotEmpty()
  academicYearId!: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  studentIds!: string[];
}
