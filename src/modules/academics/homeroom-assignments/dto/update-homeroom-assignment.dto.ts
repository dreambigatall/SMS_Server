import { PartialType } from '@nestjs/mapped-types';
import { AssignHomeroomDto } from './assign-homeroom.dto';

export class UpdateHomeroomAssignmentDto extends PartialType(AssignHomeroomDto) {}
