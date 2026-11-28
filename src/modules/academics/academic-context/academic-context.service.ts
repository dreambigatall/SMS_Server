import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AcademicTerm } from '../entities/academic-term.entity';
import { AcademicStream } from '../entities/academic-stream.entity';
import { AcademicYear } from '../entities/academic-year.entity';
import { ClassLevel } from '../entities/class-level.entity';
import { HomeroomAssignment } from '../entities/homeroom-assignment.entity';
import { SectionEnrollment } from '../entities/section-enrollment.entity';
import { Section } from '../entities/section.entity';
import { Subject } from '../entities/subject.entity';
import { TeacherAssignment } from '../entities/teacher-assignment.entity';
import { AdmissionNumberSetting } from '../../students/entities/admission-number-setting.entity';

@Injectable()
export class AcademicContextService {
  constructor(
    @InjectRepository(AcademicYear)
    private readonly academicYearsRepo: Repository<AcademicYear>,
    @InjectRepository(AcademicTerm)
    private readonly academicTermsRepo: Repository<AcademicTerm>,
    @InjectRepository(ClassLevel)
    private readonly classLevelsRepo: Repository<ClassLevel>,
    @InjectRepository(AcademicStream)
    private readonly streamsRepo: Repository<AcademicStream>,
    @InjectRepository(Section)
    private readonly sectionsRepo: Repository<Section>,
    @InjectRepository(Subject)
    private readonly subjectsRepo: Repository<Subject>,
    @InjectRepository(TeacherAssignment)
    private readonly teacherAssignmentsRepo: Repository<TeacherAssignment>,
    @InjectRepository(HomeroomAssignment)
    private readonly homeroomAssignmentsRepo: Repository<HomeroomAssignment>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
    @InjectRepository(AdmissionNumberSetting)
    private readonly admissionNumberSettingsRepo: Repository<AdmissionNumberSetting>,
  ) {}

  async current(schoolId: string) {
    const academicYear =
      (await this.academicYearsRepo.findOne({
        where: { schoolId, isCurrent: true },
      })) ??
      (await this.academicYearsRepo.findOne({
        where: { schoolId },
        order: { startDate: 'DESC' },
      }));

    const academicTerm = academicYear
      ? ((await this.academicTermsRepo.findOne({
          where: {
            schoolId,
            academicYearId: academicYear.id,
            isCurrent: true,
          },
        })) ??
        (await this.academicTermsRepo.findOne({
          where: { schoolId, academicYearId: academicYear.id },
          order: { sortOrder: 'ASC' },
        })))
      : null;

    return {
      schoolId,
      academicYear,
      academicTerm,
      ready: Boolean(academicYear),
      nextSteps: academicYear
        ? []
        : [
            {
              key: 'create_academic_year',
              label: 'Create the first academic year',
            },
          ],
    };
  }

  async onboardingChecklist(schoolId: string) {
    const [
      admissionNumberSettingsCount,
      academicYearCount,
      termCount,
      classLevelCount,
    ] = await Promise.all([
      this.admissionNumberSettingsRepo.count({ where: { schoolId } }),
      this.academicYearsRepo.count({ where: { schoolId } }),
      this.academicTermsRepo.count({ where: { schoolId } }),
      this.classLevelsRepo.count({ where: { schoolId } }),
    ]);

    const steps = [
      {
        key: 'academic_year',
        label: 'Create academic year',
        complete: academicYearCount > 0,
        count: academicYearCount,
      },
      {
        key: 'academic_term',
        label: 'Create academic terms',
        complete: termCount > 0,
        count: termCount,
      },
      {
        key: 'class_levels',
        label: 'Create class levels',
        complete: classLevelCount > 0,
        count: classLevelCount,
      },
      {
        key: 'admission_number',
        label: 'Configure admission numbers',
        complete: admissionNumberSettingsCount > 0,
        count: admissionNumberSettingsCount,
      },
    ];

    return {
      steps,
      complete: steps.every((step) => step.complete),
      nextStep: steps.find((step) => !step.complete) ?? null,
    };
  }

  async onboardingSummary(schoolId: string) {
    const checklist = await this.onboardingChecklist(schoolId);

    return {
      showWizard: !checklist.complete,
      complete: checklist.complete,
      nextStep: checklist.nextStep?.key ?? null,
    };
  }

  async structureTree(schoolId: string) {
    const [years, terms, levels, streams, sections, subjects] =
      await Promise.all([
        this.academicYearsRepo.find({
          where: { schoolId },
          order: { startDate: 'DESC' },
        }),
        this.academicTermsRepo.find({
          where: { schoolId },
          order: { academicYearId: 'ASC', sortOrder: 'ASC' },
        }),
        this.classLevelsRepo.find({
          where: { schoolId },
          order: { name: 'ASC' },
        }),
        this.streamsRepo.find({ where: { schoolId }, order: { name: 'ASC' } }),
        this.sectionsRepo.find({
          where: { schoolId },
          relations: { stream: true },
          order: { name: 'ASC' },
        }),
        this.subjectsRepo.find({
          where: { schoolId },
          order: { name: 'ASC' },
        }),
      ]);

    return {
      years: years.map((year) => ({
        ...year,
        terms: terms.filter((term) => term.academicYearId === year.id),
      })),
      classLevels: levels.map((level) => ({
        ...level,
        streams: streams
          .filter((stream) => stream.classLevelId === level.id)
          .map((stream) => ({
            ...stream,
            sections: sections.filter(
              (section) => section.streamId === stream.id,
            ),
          })),
        sections: sections.filter(
          (section) => section.classLevelId === level.id && !section.streamId,
        ),
      })),
      subjects,
    };
  }
}
