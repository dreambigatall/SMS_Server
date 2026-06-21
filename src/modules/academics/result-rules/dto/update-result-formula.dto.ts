import { PartialType } from '@nestjs/mapped-types';
import { CreateResultFormulaDto } from './create-result-formula.dto';

export class UpdateResultFormulaDto extends PartialType(CreateResultFormulaDto) {}
