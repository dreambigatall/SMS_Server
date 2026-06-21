import { IsEnum } from 'class-validator';
import { ExamPeriodStatus } from '../enums/exam-period-status.enum';

export class UpdateExamPeriodStatusDto {
  @IsEnum(ExamPeriodStatus)
  examStatus!: ExamPeriodStatus;
}
