import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  CLIENT_REPORTABLE_EVENTS,
  OnlineExamStatus,
  OnlineQuestionType,
  ResultsVisibility,
  AttemptPolicy,
  ScoreTargetType,
} from '../enums/online-exam.enums';

export const MAX_QUESTIONS_PER_EXAM = 200;

export class CreateOnlineExamDto {
  @IsUUID('4')
  subjectId!: string;

  @IsUUID('4')
  academicYearId!: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  instructions?: string;

  @IsDateString()
  opensAt!: string;

  @IsDateString()
  closesAt!: string;

  @IsInt()
  @Min(1)
  @Max(600)
  durationMinutes!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxAttempts?: number;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @IsEnum(ResultsVisibility)
  resultsVisibility?: ResultsVisibility;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  sectionIds!: string[];
}

/** All fields optional; which ones may change depends on the exam status. */
export class UpdateOnlineExamDto {
  @IsOptional()
  @IsUUID('4')
  subjectId?: string;

  @IsOptional()
  @IsUUID('4')
  academicTermId?: string | null;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  instructions?: string | null;

  @IsOptional()
  @IsDateString()
  opensAt?: string;

  @IsOptional()
  @IsDateString()
  closesAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  durationMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  maxAttempts?: number;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @IsOptional()
  @IsEnum(ResultsVisibility)
  resultsVisibility?: ResultsVisibility;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('4', { each: true })
  sectionIds?: string[];
}

export class QuestionOptionDto {
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,40}$/, {
    message: 'option id must be 1-40 letters, digits, _ or -',
  })
  id!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text!: string;
}

export class OnlineExamQuestionDto {
  @IsEnum(OnlineQuestionType)
  type!: OnlineQuestionType;

  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  prompt!: string;

  /** Required for single/multiple choice. Ignored for true/false. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  correctOptionIds?: string[];

  /** Short answer only. Leave empty to grade by hand. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  acceptedAnswers?: string[];

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.5)
  @Max(1000)
  points!: number;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  explanation?: string;
}

export class ReplaceOnlineExamQuestionsDto {
  @IsArray()
  @ArrayMaxSize(MAX_QUESTIONS_PER_EXAM)
  @ValidateNested({ each: true })
  @Type(() => OnlineExamQuestionDto)
  questions!: OnlineExamQuestionDto[];
}

export class UpdateOnlineExamStatusDto {
  @IsEnum(OnlineExamStatus)
  status!: OnlineExamStatus;
}

export class OnlineExamsQueryDto {
  @IsOptional()
  @IsUUID('4')
  academicYearId?: string;

  @IsOptional()
  @IsUUID('4')
  subjectId?: string;

  @IsOptional()
  @IsEnum(OnlineExamStatus)
  status?: OnlineExamStatus;
}

export class ManualGradeDto {
  @IsUUID('4')
  questionId!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  awardedPoints!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  feedback?: string;
}

export class GradeAttemptDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_QUESTIONS_PER_EXAM)
  @ValidateNested({ each: true })
  @Type(() => ManualGradeDto)
  grades!: ManualGradeDto[];
}

export class SaveAnswerDto {
  @IsObject()
  answer!: {
    optionId?: string;
    optionIds?: string[];
    text?: string;
  };
}

export class AttemptEventDto {
  @IsIn(CLIENT_REPORTABLE_EVENTS)
  type!: (typeof CLIENT_REPORTABLE_EVENTS)[number];

  @IsOptional()
  @IsObject()
  details?: Record<string, unknown>;
}

export class UpdateSebSettingsDto {
  @IsOptional()
  @IsBoolean()
  sebRequired?: boolean;

  /** Config Keys shown in the SEB Config Tool (64 hex characters each). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @Matches(/^\s*[A-Fa-f0-9]{64}\s*$/, {
    each: true,
    message: 'Each Config Key must be 64 hexadecimal characters',
  })
  configKeys?: string[];

  /** Optional Browser Exam Keys (one per SEB version/platform you allow). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @Matches(/^\s*[A-Fa-f0-9]{64}\s*$/, {
    each: true,
    message: 'Each Browser Exam Key must be 64 hexadecimal characters',
  })
  browserExamKeys?: string[];
}

export class PushScoresDto {
  @IsEnum(ScoreTargetType)
  target!: ScoreTargetType;

  /** Required when target is EXAM_PERIOD. */
  @IsOptional()
  @IsUUID('4')
  examPeriodId?: string;

  @IsOptional()
  @IsEnum(AttemptPolicy)
  attemptPolicy?: AttemptPolicy;

  /** Students who never sat the exam: leave blank (default) or record 0. */
  @IsOptional()
  @IsIn(['SKIP', 'ZERO'])
  missingAs?: 'SKIP' | 'ZERO';
}

export class SetAccommodationDto {
  @IsUUID('4')
  studentId!: string;

  /** 0 removes the accommodation. */
  @IsInt()
  @Min(0)
  @Max(600)
  extraMinutes!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class ExtendAttemptDto {
  @IsInt()
  @Min(1)
  @Max(240)
  minutes!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class GenerateSebConfigDto {
  /** Turn on SEB's URL filter so only the school app and API can load. */
  @IsOptional()
  @IsBoolean()
  restrictUrls?: boolean;

  @IsOptional()
  @IsBoolean()
  allowSpellCheck?: boolean;

  @IsOptional()
  @IsBoolean()
  allowReload?: boolean;

  /** Switch "Require Safe Exam Browser" on after generating. */
  @IsOptional()
  @IsBoolean()
  requireSeb?: boolean;
}
