import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../../common/dtos/pagination.dto';

export class TeacherAssignmentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;
}
