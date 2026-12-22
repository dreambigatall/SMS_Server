import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { QuestionDifficulty } from '../../entities/question-bank-item.entity';
import { OnlineQuestionType } from '../enums/online-exam.enums';
import { OnlineExamQuestionDto } from './online-exam.dto';

export class CreateBankQuestionDto extends OnlineExamQuestionDto {
  @IsUUID('4')
  subjectId!: string;

  @IsOptional()
  @IsUUID('4')
  classLevelId?: string;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];
}

/** Subject can't change; everything else can. */
export class UpdateBankQuestionDto extends OnlineExamQuestionDto {
  @IsOptional()
  @IsUUID('4')
  classLevelId?: string | null;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];
}

export class QuestionBankQueryDto {
  @IsOptional()
  @IsUUID('4')
  subjectId?: string;

  @IsOptional()
  @IsUUID('4')
  classLevelId?: string;

  @IsOptional()
  @IsEnum(OnlineQuestionType)
  type?: OnlineQuestionType;

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  tag?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  /** Only questions I created. */
  @IsOptional()
  @IsString()
  mine?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ImportBankQuestionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  bankItemIds!: string[];
}

export class SaveExamQuestionsToBankDto {
  /** Exam question ids to save; omit to save every question. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  questionIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];

  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;
}

/** One reviewed question from an Excel import. */
export class ImportQuestionItemDto extends OnlineExamQuestionDto {
  @IsOptional()
  @IsEnum(QuestionDifficulty)
  difficulty?: QuestionDifficulty;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];
}

/** Saves the questions the teacher kept after previewing an Excel file. */
export class ImportQuestionsDto {
  @IsUUID('4')
  subjectId!: string;

  @IsOptional()
  @IsUUID('4')
  classLevelId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ImportQuestionItemDto)
  questions!: ImportQuestionItemDto[];
}
