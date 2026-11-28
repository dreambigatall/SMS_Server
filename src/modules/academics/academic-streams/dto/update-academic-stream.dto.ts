import { PartialType } from '@nestjs/mapped-types';
import { CreateAcademicStreamDto } from './create-academic-stream.dto';

export class UpdateAcademicStreamDto extends PartialType(
  CreateAcademicStreamDto,
) {}
