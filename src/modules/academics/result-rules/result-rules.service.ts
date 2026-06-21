import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { assertNoDependencies } from '../../../common/database/dependency-checks';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { ClassLevel } from '../entities/class-level.entity';
import { ExamPeriod } from '../entities/exam-period.entity';
import { GradingScaleBand } from '../entities/grading-scale-band.entity';
import { GradingScale } from '../entities/grading-scale.entity';
import { ResultFormulaComponent } from '../entities/result-formula-component.entity';
import { ResultFormula } from '../entities/result-formula.entity';
import { Subject } from '../entities/subject.entity';
import { CreateGradingScaleDto } from './dto/create-grading-scale.dto';
import {
  CreateResultFormulaComponentDto,
  CreateResultFormulaDto,
} from './dto/create-result-formula.dto';
import { ResultFormulasQueryDto } from './dto/result-rules-query.dto';
import { UpdateGradingScaleDto } from './dto/update-grading-scale.dto';
import { UpdateResultFormulaDto } from './dto/update-result-formula.dto';
import { ResultComponentType } from './enums/result-component-type.enum';

@Injectable()
export class ResultRulesService {
  constructor(
    @InjectRepository(GradingScale)
    private readonly gradingScalesRepo: Repository<GradingScale>,
    @InjectRepository(GradingScaleBand)
    private readonly gradingScaleBandsRepo: Repository<GradingScaleBand>,
    @InjectRepository(ResultFormula)
    private readonly formulasRepo: Repository<ResultFormula>,
    @InjectRepository(ResultFormulaComponent)
    private readonly formulaComponentsRepo: Repository<ResultFormulaComponent>,
    @InjectRepository(AcademicYear)
    private readonly yearsRepo: Repository<AcademicYear>,
    @InjectRepository(AcademicTerm)
    private readonly termsRepo: Repository<AcademicTerm>,
    @InjectRepository(ClassLevel)
    private readonly classLevelsRepo: Repository<ClassLevel>,
    @InjectRepository(Subject)
    private readonly subjectsRepo: Repository<Subject>,
    @InjectRepository(ExamPeriod)
    private readonly examPeriodsRepo: Repository<ExamPeriod>,
    private readonly dataSource: DataSource,
  ) {}

  async createGradingScale(user: CurrentUser, dto: CreateGradingScaleDto) {
    this.assertCanManageResultRules(user);
    this.validateBands(dto.bands);

    return this.dataSource.transaction(async (manager) => {
      if (dto.isDefault) {
        await manager.update(
          GradingScale,
          { schoolId: user.schoolId, isDefault: true },
          { isDefault: false },
        );
      }

      const scale = await manager.save(
        manager.create(GradingScale, {
          schoolId: user.schoolId,
          name: dto.name,
          isDefault: dto.isDefault ?? false,
          status: RecordStatus.ACTIVE,
          createdById: user.userId,
        }),
      );

      await manager.save(
        dto.bands.map((band) =>
          manager.create(GradingScaleBand, {
            gradingScaleId: scale.id,
            label: band.label,
            remark: band.remark ?? null,
            minScore: band.minScore.toFixed(2),
            maxScore: band.maxScore.toFixed(2),
            sortOrder: band.sortOrder,
            status: RecordStatus.ACTIVE,
            createdById: user.userId,
          }),
        ),
      );

      return this.getGradingScale(scale.id, user.schoolId);
    });
  }

  async findGradingScales(user: CurrentUser) {
    await this.assertCanViewResultRules(user);
    return this.gradingScalesRepo.find({
      where: { schoolId: user.schoolId },
      relations: { bands: true },
      order: {
        isDefault: 'DESC',
        createdAt: 'DESC',
        bands: { sortOrder: 'ASC' },
      },
    });
  }

  async updateGradingScale(
    user: CurrentUser,
    id: string,
    dto: UpdateGradingScaleDto,
  ) {
    this.assertCanManageResultRules(user);
    const scale = await this.getGradingScaleOrThrow(id, user.schoolId);

    if (dto.bands) {
      this.validateBands(dto.bands);
    }

    return this.dataSource.transaction(async (manager) => {
      if (dto.isDefault) {
        await manager.update(
          GradingScale,
          { schoolId: user.schoolId, isDefault: true },
          { isDefault: false },
        );
      }

      if (dto.name !== undefined) scale.name = dto.name;
      if (dto.isDefault !== undefined) scale.isDefault = dto.isDefault;
      scale.updatedById = user.userId;

      let savedScale: GradingScale;
      try {
        savedScale = await manager.save(scale);
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'code' in err &&
          (err as { code?: unknown }).code === '23505'
        ) {
          throw new ConflictException(
            'Grading scale name already exists in this school',
          );
        }
        throw err;
      }

      if (dto.bands) {
        // Use hard delete here: grading_scale_bands has a unique constraint on (gradingScaleId, label),
        // and soft-deleted rows still occupy that unique key.
        await manager.delete(GradingScaleBand, { gradingScaleId: scale.id });
        await manager.save(
          dto.bands.map((band) =>
            manager.create(GradingScaleBand, {
              gradingScaleId: scale.id,
              label: band.label,
              remark: band.remark ?? null,
              minScore: band.minScore.toFixed(2),
              maxScore: band.maxScore.toFixed(2),
              sortOrder: band.sortOrder,
              status: RecordStatus.ACTIVE,
              createdById: user.userId,
            }),
          ),
        );
      }

      return this.getGradingScale(savedScale.id, user.schoolId);
    });
  }

  async removeGradingScale(user: CurrentUser, id: string) {
    this.assertCanManageResultRules(user);
    await this.getGradingScaleOrThrow(id, user.schoolId);
    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'result_formulas',
          table: 'result_formulas',
          where: `"gradingScaleId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
      ],
      'Grading scale cannot be deleted because result formulas reference it',
    );

    const result = await this.gradingScalesRepo.softDelete({
      id,
      schoolId: user.schoolId,
    });
    if (!result.affected) {
      throw new NotFoundException('Grading scale not found');
    }
    return { deleted: true };
  }

  async createFormula(user: CurrentUser, dto: CreateResultFormulaDto) {
    this.assertCanManageResultRules(user);
    await this.assertFormulaScope(user.schoolId, dto);
    this.validateFormulaComponents(dto.components);

    return this.dataSource.transaction(async (manager) => {
      if (dto.isDefault) {
        await manager.update(
          ResultFormula,
          {
            schoolId: user.schoolId,
            academicYearId: dto.academicYearId,
            academicTermId: dto.academicTermId ?? null,
            classLevelId: dto.classLevelId ?? null,
            subjectId: dto.subjectId ?? null,
            isDefault: true,
          },
          { isDefault: false },
        );
      }

      const formula = await manager.save(
        manager.create(ResultFormula, {
          schoolId: user.schoolId,
          academicYearId: dto.academicYearId,
          academicTermId: dto.academicTermId ?? null,
          classLevelId: dto.classLevelId ?? null,
          subjectId: dto.subjectId ?? null,
          gradingScaleId: dto.gradingScaleId,
          name: dto.name,
          isDefault: dto.isDefault ?? false,
          status: RecordStatus.ACTIVE,
          createdById: user.userId,
        }),
      );

      await manager.save(
        dto.components.map((component) =>
          manager.create(ResultFormulaComponent, {
            resultFormulaId: formula.id,
            componentType: component.componentType,
            examPeriodId: component.examPeriodId ?? null,
            weightPercent: component.weightPercent.toFixed(2),
            sortOrder: component.sortOrder,
            status: RecordStatus.ACTIVE,
            createdById: user.userId,
          }),
        ),
      );

      return this.getFormula(formula.id, user.schoolId);
    });
  }

  async findFormulas(user: CurrentUser, query: ResultFormulasQueryDto) {
    await this.assertCanViewResultRules(user);
    return this.formulasRepo.find({
      where: {
        schoolId: user.schoolId,
        ...(query.academicYearId
          ? { academicYearId: query.academicYearId }
          : {}),
        ...(query.academicTermId
          ? { academicTermId: query.academicTermId }
          : {}),
        ...(query.classLevelId ? { classLevelId: query.classLevelId } : {}),
        ...(query.subjectId ? { subjectId: query.subjectId } : {}),
      },
      relations: {
        academicYear: true,
        academicTerm: true,
        classLevel: true,
        subject: true,
        gradingScale: { bands: true },
        components: { examPeriod: true },
      },
      order: {
        isDefault: 'DESC',
        createdAt: 'DESC',
        components: { sortOrder: 'ASC' },
      },
    });
  }

  async updateFormula(
    user: CurrentUser,
    id: string,
    dto: UpdateResultFormulaDto,
  ) {
    this.assertCanManageResultRules(user);
    const formula = await this.getFormulaOrThrow(id, user.schoolId);
    const merged = this.mergeFormulaUpdate(formula, dto);

    if (dto.components) {
      this.validateFormulaComponents(dto.components);
    }
    await this.assertFormulaScope(user.schoolId, merged);

    return this.dataSource.transaction(async (manager) => {
      if (merged.isDefault) {
        await manager.update(
          ResultFormula,
          {
            schoolId: user.schoolId,
            academicYearId: merged.academicYearId,
            academicTermId: merged.academicTermId ?? null,
            classLevelId: merged.classLevelId ?? null,
            subjectId: merged.subjectId ?? null,
            isDefault: true,
          },
          { isDefault: false },
        );
      }

      formula.academicYearId = merged.academicYearId;
      formula.academicTermId = merged.academicTermId ?? null;
      formula.classLevelId = merged.classLevelId ?? null;
      formula.subjectId = merged.subjectId ?? null;
      formula.gradingScaleId = merged.gradingScaleId;
      formula.name = merged.name;
      formula.isDefault = merged.isDefault ?? formula.isDefault;
      formula.updatedById = user.userId;

      await manager.save(formula);

      if (dto.components) {
        await manager.softDelete(ResultFormulaComponent, {
          resultFormulaId: formula.id,
        });
        await manager.save(
          dto.components.map((component) =>
            manager.create(ResultFormulaComponent, {
              resultFormulaId: formula.id,
              componentType: component.componentType,
              examPeriodId: component.examPeriodId ?? null,
              weightPercent: component.weightPercent.toFixed(2),
              sortOrder: component.sortOrder,
              status: RecordStatus.ACTIVE,
              createdById: user.userId,
            }),
          ),
        );
      }

      return this.getFormula(formula.id, user.schoolId);
    });
  }

  async removeFormula(user: CurrentUser, id: string) {
    this.assertCanManageResultRules(user);
    await this.getFormulaOrThrow(id, user.schoolId);

    const result = await this.formulasRepo.softDelete({
      id,
      schoolId: user.schoolId,
    });
    if (!result.affected) {
      throw new NotFoundException('Result formula not found');
    }
    return { deleted: true };
  }

  private assertCanManageResultRules(user: CurrentUser) {
    if (!user.permissions?.includes('manage_result_rules')) {
      throw new ForbiddenException('Missing permission: manage_result_rules');
    }
  }

  private async assertCanViewResultRules(user: CurrentUser) {
    if (
      user.permissions?.includes('manage_result_rules') ||
      user.permissions?.includes('view_result_rules')
    ) {
      return;
    }
    throw new ForbiddenException(
      'Missing one of permissions: manage_result_rules, view_result_rules',
    );
  }

  private validateBands(bands: CreateGradingScaleDto['bands']) {
    const labels = new Set<string>();
    const sorted = [...bands].sort((a, b) => a.minScore - b.minScore);

    for (const band of bands) {
      if (labels.has(band.label.toLowerCase())) {
        throw new BadRequestException('Duplicate grade labels are not allowed');
      }
      labels.add(band.label.toLowerCase());
      if (band.minScore > band.maxScore) {
        throw new BadRequestException(
          'Grade band min score cannot exceed max score',
        );
      }
    }

    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].minScore <= sorted[i - 1].maxScore) {
        throw new BadRequestException('Grade bands cannot overlap');
      }
    }
  }

  private mergeFormulaUpdate(
    formula: ResultFormula,
    dto: UpdateResultFormulaDto,
  ): CreateResultFormulaDto {
    const components =
      dto.components ??
      (formula.components ?? []).map((component) => ({
        componentType: component.componentType,
        examPeriodId: component.examPeriodId ?? undefined,
        weightPercent: Number(component.weightPercent),
        sortOrder: component.sortOrder,
      }));

    return {
      name: dto.name ?? formula.name,
      academicYearId: dto.academicYearId ?? formula.academicYearId,
      academicTermId:
        dto.academicTermId !== undefined
          ? dto.academicTermId
          : (formula.academicTermId ?? undefined),
      classLevelId:
        dto.classLevelId !== undefined
          ? dto.classLevelId
          : (formula.classLevelId ?? undefined),
      subjectId:
        dto.subjectId !== undefined
          ? dto.subjectId
          : (formula.subjectId ?? undefined),
      gradingScaleId: dto.gradingScaleId ?? formula.gradingScaleId,
      isDefault: dto.isDefault ?? formula.isDefault,
      components,
    };
  }

  private validateFormulaComponents(
    components: CreateResultFormulaComponentDto[],
  ) {
    const total = components.reduce(
      (sum, component) => sum + component.weightPercent,
      0,
    );
    if (Math.abs(total - 100) > 0.01) {
      throw new BadRequestException(
        'Formula component weights must total 100%',
      );
    }

    for (const component of components) {
      if (
        component.componentType === ResultComponentType.FORMAL_EXAM &&
        !component.examPeriodId
      ) {
        throw new BadRequestException(
          'Formal exam components require an exam period',
        );
      }
      if (
        component.componentType === ResultComponentType.GRADEBOOK_AVERAGE &&
        component.examPeriodId
      ) {
        throw new BadRequestException(
          'Gradebook average components cannot use an exam period',
        );
      }
    }
  }

  private async assertFormulaScope(
    schoolId: string,
    dto: CreateResultFormulaDto,
  ) {
    const [year, scale] = await Promise.all([
      this.yearsRepo.findOne({ where: { id: dto.academicYearId, schoolId } }),
      this.gradingScalesRepo.findOne({
        where: { id: dto.gradingScaleId, schoolId },
      }),
    ]);
    if (!year) throw new BadRequestException('Academic year not found');
    if (!scale) throw new BadRequestException('Grading scale not found');

    if (dto.academicTermId) {
      const term = await this.termsRepo.findOne({
        where: {
          id: dto.academicTermId,
          schoolId,
          academicYearId: dto.academicYearId,
        },
      });
      if (!term) throw new BadRequestException('Academic term not found');
    }

    if (dto.classLevelId) {
      const classLevel = await this.classLevelsRepo.findOne({
        where: { id: dto.classLevelId, schoolId },
      });
      if (!classLevel) throw new BadRequestException('Class level not found');
    }

    if (dto.subjectId) {
      const subject = await this.subjectsRepo.findOne({
        where: { id: dto.subjectId, schoolId },
      });
      if (!subject) throw new BadRequestException('Subject not found');
    }

    for (const component of dto.components) {
      if (!component.examPeriodId) continue;
      const examPeriod = await this.examPeriodsRepo.findOne({
        where: {
          id: component.examPeriodId,
          schoolId,
          academicYearId: dto.academicYearId,
        },
      });
      if (!examPeriod) throw new BadRequestException('Exam period not found');
    }
  }

  private async getGradingScale(id: string, schoolId: string) {
    return this.gradingScalesRepo.findOne({
      where: { id, schoolId },
      relations: { bands: true },
      order: { bands: { sortOrder: 'ASC' } },
    });
  }

  private async getGradingScaleOrThrow(id: string, schoolId: string) {
    const scale = await this.gradingScalesRepo.findOne({
      where: { id, schoolId },
      relations: { bands: true },
      order: { bands: { sortOrder: 'ASC' } },
    });
    if (!scale) throw new NotFoundException('Grading scale not found');
    return scale;
  }

  private async getFormulaOrThrow(id: string, schoolId: string) {
    const formula = await this.formulasRepo.findOne({
      where: { id, schoolId },
      relations: {
        academicYear: true,
        academicTerm: true,
        classLevel: true,
        subject: true,
        gradingScale: { bands: true },
        components: { examPeriod: true },
      },
      order: { components: { sortOrder: 'ASC' } },
    });
    if (!formula) throw new NotFoundException('Result formula not found');
    return formula;
  }

  private async getFormula(id: string, schoolId: string) {
    return this.formulasRepo.findOne({
      where: { id, schoolId },
      relations: {
        academicYear: true,
        academicTerm: true,
        classLevel: true,
        subject: true,
        gradingScale: { bands: true },
        components: { examPeriod: true },
      },
      order: { components: { sortOrder: 'ASC' } },
    });
  }
}
