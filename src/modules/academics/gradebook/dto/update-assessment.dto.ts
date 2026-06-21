import { OmitType, PartialType } from '@nestjs/mapped-types';
import { CreateAssessmentDto } from './create-assessment.dto';

export class UpdateAssessmentDto extends PartialType(
  OmitType(CreateAssessmentDto, [
    'sectionId',
    'subjectId',
    'academicYearId',
  ] as const),
) {}
