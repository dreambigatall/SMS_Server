/**
 * Creates a complete demo school for testing online exams and Safe Exam
 * Browser end to end, using the app's own services (same validation,
 * permissions and SEB file generation as the API).
 *
 *   PUBLIC_APP_URL=https://<web>.onrender.com \
 *   PUBLIC_API_URL=https://<api>.onrender.com \
 *   CORS_ORIGINS=https://<web>.onrender.com \
 *   npm run seed:seb-demo
 *
 * PUBLIC_APP_URL / PUBLIC_API_URL must match the deployed services exactly:
 * the generated .seb file points SEB at PUBLIC_APP_URL, and its Config Key is
 * what the deployed API will accept.
 *
 * Logins (with generated passwords) are written to SEB_DEMO_LOGINS.md in the
 * project root, which is git-ignored. Set DEMO_SCHOOL_CODE to create another
 * demo school (default SEBDEMO; the script refuses to reuse a code).
 */
import 'reflect-metadata';
import 'dotenv/config';
import { randomInt } from 'crypto';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../app.module';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { CurrentUser } from '../../modules/auth/decorators/current-user.decorator';
import { AcademicTerm } from '../../modules/academics/entities/academic-term.entity';
import { AcademicYear } from '../../modules/academics/entities/academic-year.entity';
import { ClassLevel } from '../../modules/academics/entities/class-level.entity';
import { Section } from '../../modules/academics/entities/section.entity';
import { SectionEnrollment } from '../../modules/academics/entities/section-enrollment.entity';
import { Subject } from '../../modules/academics/entities/subject.entity';
import { AcademicTermType } from '../../modules/academics/enums/academic-term-type.enum';
import { OnlineExamQuestionDto } from '../../modules/academics/online-exams/dto/online-exam.dto';
import {
  OnlineExamStatus,
  OnlineQuestionType,
  ResultsVisibility,
} from '../../modules/academics/online-exams/enums/online-exam.enums';
import { OnlineExamsService } from '../../modules/academics/online-exams/services/online-exams.service';
import { Role } from '../../modules/roles/entities/role.entity';
import { School } from '../../modules/schools/entities/school.entity';
import { SchoolApprovalService } from '../../modules/schools/services/school-approval.service';
import { SchoolOnboardingService } from '../../modules/schools/services/school-onboarding.service';
import { Student } from '../../modules/students/entities/student.entity';
import { AdmissionNumberService } from '../../modules/students/services/admission-number.service';
import { StudentAccountsService } from '../../modules/students/services/student-accounts.service';

const SCHOOL_CODE = (process.env.DEMO_SCHOOL_CODE ?? 'SEBDEMO').toUpperCase();
const LOGINS_FILE = join(process.cwd(), 'SEB_DEMO_LOGINS.md');

function password(length = 12): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const chars = [letters[randomInt(letters.length)], digits[randomInt(digits.length)]];
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function isoDate(daysFromToday: number): string {
  return new Date(Date.now() + daysFromToday * 86_400_000)
    .toISOString()
    .slice(0, 10);
}

const QUESTIONS: OnlineExamQuestionDto[] = [
  {
    type: OnlineQuestionType.SINGLE_CHOICE,
    prompt: 'What is 7 × 8?',
    options: [
      { id: 'a', text: '54' },
      { id: 'b', text: '56' },
      { id: 'c', text: '64' },
      { id: 'd', text: '48' },
    ],
    correctOptionIds: ['b'],
    points: 2,
    explanation: '7 × 8 = 56.',
  },
  {
    type: OnlineQuestionType.MULTIPLE_CHOICE,
    prompt: 'Which of these are prime numbers? (choose all that apply)',
    options: [
      { id: 'a', text: '2' },
      { id: 'b', text: '9' },
      { id: 'c', text: '11' },
      { id: 'd', text: '15' },
    ],
    correctOptionIds: ['a', 'c'],
    points: 3,
  },
  {
    type: OnlineQuestionType.TRUE_FALSE,
    prompt: 'The sum of the angles in a triangle is 180°.',
    correctOptionIds: ['true'],
    points: 1,
  },
  {
    type: OnlineQuestionType.SHORT_ANSWER,
    prompt: 'Solve for x: 2x + 6 = 20',
    acceptedAnswers: ['7', 'x = 7', 'x=7'],
    points: 2,
  },
  {
    type: OnlineQuestionType.SHORT_ANSWER,
    prompt: 'In one or two sentences, explain what a fraction is.',
    acceptedAnswers: [],
    points: 2,
    explanation: 'Marked by the teacher.',
  },
];

async function main() {
  const appUrl = process.env.PUBLIC_APP_URL;
  const apiUrl = process.env.PUBLIC_API_URL;
  if (!appUrl || !apiUrl) {
    throw new Error('Set PUBLIC_APP_URL and PUBLIC_API_URL to the deployed URLs');
  }

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const ds = app.get(DataSource);
    if (await ds.getRepository(School).exists({ where: { schoolCode: SCHOOL_CODE } })) {
      throw new Error(
        `School code ${SCHOOL_CODE} already exists. Use DEMO_SCHOOL_CODE=<new code> to create another demo school.`,
      );
    }

    // 1. School + principal (Super Admin), approved like a platform admin would.
    const ownerEmail = `principal.${SCHOOL_CODE.toLowerCase()}@example.com`;
    const ownerPassword = password(14);
    const { school, ownerUser } = await app
      .get(SchoolOnboardingService)
      .createSchoolWithOwner({
        schoolName: 'SEB Demo High School',
        schoolCode: SCHOOL_CODE,
        contactEmail: ownerEmail,
        ownerFirstName: 'Demo',
        ownerLastName: 'Principal',
        ownerPassword,
      } as never);
    await app.get(SchoolApprovalService).updateStatus(school.id, RecordStatus.ACTIVE);

    const superAdmin = await ds.getRepository(Role).findOne({
      where: { schoolId: school.id, name: 'Super Admin' },
      relations: { permissions: true },
    });
    const principal: CurrentUser = {
      userId: ownerUser.id,
      schoolId: school.id,
      permissions: (superAdmin?.permissions ?? []).map((p) => p.key),
    };

    // 2. Academic setup (also completes the onboarding wizard checklist).
    await app.get(AdmissionNumberService).upsertSettings(school.id, {
      prefix: 'SEB',
      separator: '-',
      yearMode: 'NONE',
      sequencePadding: 4,
      resetPolicy: 'NEVER',
    } as never);

    const base = { schoolId: school.id, status: RecordStatus.ACTIVE, createdById: ownerUser.id };
    const yearStart = new Date().getFullYear();
    const year = await ds.getRepository(AcademicYear).save(
      ds.getRepository(AcademicYear).create({
        ...base,
        name: `${yearStart}-${yearStart + 1}`,
        startDate: isoDate(-60),
        endDate: isoDate(300),
        isCurrent: true,
      }),
    );
    const term = await ds.getRepository(AcademicTerm).save(
      ds.getRepository(AcademicTerm).create({
        ...base,
        academicYearId: year.id,
        name: 'Term 1',
        type: AcademicTermType.CUSTOM,
        code: 'T1',
        sortOrder: 1,
        startDate: isoDate(-60),
        endDate: isoDate(90),
        isCurrent: true,
      }),
    );
    const grade = await ds
      .getRepository(ClassLevel)
      .save(ds.getRepository(ClassLevel).create({ ...base, name: 'Grade 10' }));
    const section = await ds.getRepository(Section).save(
      ds.getRepository(Section).create({
        ...base,
        classLevelId: grade.id,
        name: 'A',
        roomNumber: 'Lab 1',
      }),
    );
    const math = await ds
      .getRepository(Subject)
      .save(ds.getRepository(Subject).create({ ...base, name: 'Mathematics', code: 'MATH' }));

    // 3. Students, enrolled in Grade 10 A, each with a student login.
    const people = [
      ['Abebe', 'Kebede', 'Male'],
      ['Sara', 'Tesfaye', 'Female'],
      ['Daniel', 'Alemu', 'Male'],
    ];
    const studentLogins: Array<{ name: string; admission: string; password: string }> = [];
    for (const [index, [firstName, lastName, gender]] of people.entries()) {
      const admission = `SEB-${String(index + 1).padStart(4, '0')}`;
      const student = await ds.getRepository(Student).save(
        ds.getRepository(Student).create({
          ...base,
          firstName,
          lastName,
          gender,
          admissionNumber: admission,
          dateOfBirth: `2010-0${index + 1}-15`,
          enrollmentDate: isoDate(-60),
          entryAcademicYearId: year.id,
          entryClassLevelId: grade.id,
        }),
      );
      await ds.getRepository(SectionEnrollment).save(
        ds.getRepository(SectionEnrollment).create({
          ...base,
          studentId: student.id,
          sectionId: section.id,
          academicYearId: year.id,
        }),
      );
      const studentPassword = password(10);
      await app.get(StudentAccountsService).createAccount(
        school.id,
        ownerUser.id,
        student.id,
        { password: studentPassword, mustChangePassword: false },
      );
      studentLogins.push({ name: `${firstName} ${lastName}`, admission, password: studentPassword });
    }

    // 4. Online exams: one locked to Safe Exam Browser, one ordinary.
    const exams = app.get(OnlineExamsService);
    const window = {
      subjectId: math.id,
      academicYearId: year.id,
      academicTermId: term.id,
      opensAt: new Date(Date.now() - 5 * 60_000).toISOString(),
      closesAt: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      sectionIds: [section.id],
      maxAttempts: 3,
      resultsVisibility: ResultsVisibility.AFTER_SUBMIT,
    };

    const sebExam = await exams.create(principal, {
      ...window,
      title: 'SEB Test Quiz — Mathematics',
      instructions:
        'This quiz must be taken in Safe Exam Browser. Answers save automatically. Submit when you are done; Safe Exam Browser then closes.',
      durationMinutes: 15,
    });
    await exams.replaceQuestions(principal, sebExam.id, { questions: QUESTIONS });
    const seb = await exams.generateSebConfig(
      principal,
      sebExam.id,
      { requireSeb: true, restrictUrls: false, allowReload: true, allowSpellCheck: false },
      apiUrl,
    );
    await exams.updateStatus(principal, sebExam.id, { status: OnlineExamStatus.PUBLISHED });

    const practice = await exams.create(principal, {
      ...window,
      title: 'Practice Quiz (normal browser) — Mathematics',
      instructions: 'No Safe Exam Browser needed. Use this to check that exams work in a normal browser.',
      durationMinutes: 10,
    });
    await exams.replaceQuestions(principal, practice.id, { questions: QUESTIONS.slice(0, 3) });
    await exams.updateStatus(principal, practice.id, { status: OnlineExamStatus.PUBLISHED });

    // 5. Hand-over file (git-ignored; never commit it).
    const lines = [
      '# SEB demo school — test logins',
      '',
      '> Generated by `npm run seed:seb-demo`. Git-ignored: do not commit or share.',
      '',
      `Website: ${appUrl}/login`,
      '',
      '## Principal (Staff & parents tab)',
      '',
      `- Email: \`${ownerEmail}\``,
      `- Password: \`${ownerPassword}\``,
      '',
      '## Students (Student tab)',
      '',
      `School code: \`${SCHOOL_CODE}\``,
      '',
      '| Student | Admission number | Password |',
      '|---|---|---|',
      ...studentLogins.map((s) => `| ${s.name} | \`${s.admission}\` | \`${s.password}\` |`),
      '',
      '## Exams (Grade 10 A, Mathematics, open for 14 days, 3 attempts each)',
      '',
      `- **SEB Test Quiz** — requires Safe Exam Browser (exam id \`${sebExam.id}\`)`,
      `  - Generated .seb file: \`${seb.configFile?.fileName}\``,
      `  - Config Key: \`${seb.configFile?.configKey}\``,
      `  - Opens in SEB at: ${seb.examStartUrl}`,
      `- **Practice Quiz** — normal browser (exam id \`${practice.id}\`)`,
      '',
    ];
    writeFileSync(LOGINS_FILE, lines.join('\n'), 'utf8');

    console.log('Demo school created:', SCHOOL_CODE);
    console.log('SEB exam:', sebExam.id, 'config key:', seb.configFile?.configKey);
    console.log('SEB start URL:', seb.examStartUrl);
    console.log('Practice exam:', practice.id);
    console.log('Logins written to', LOGINS_FILE);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
