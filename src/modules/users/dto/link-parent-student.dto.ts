import { IsUUID } from 'class-validator';

export class LinkParentStudentDto {
  @IsUUID('4')
  studentId!: string;
}
