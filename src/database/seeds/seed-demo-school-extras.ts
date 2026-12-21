/**
 * Fills out the demo school made by `npm run seed:seb-demo` so every screen
 * has real-looking data: grades 9–12 with sections and streams, a full set of
 * subjects, all three terms, teachers (with logins) assigned to every class,
 * homeroom teachers, more students (with logins) and parents linked to them.
 *
 *   npm run seed:demo-extras
 *
 * Safe to run again: anything that already exists (matched by name, code or
 * email) is reused, not duplicated. Teachers and parents are created through
 * invite codes, the same way real staff and parents register.
 *
 * New logins are appended to SEB_DEMO_LOGINS.md (git-ignored, never commit it).
 * Set DEMO_SCHOOL_CODE when the demo school uses another code (default SEBDEMO).
 *
 * RESET_DEMO_PASSWORDS=1 gives every account this script manages (its teachers,
 * parents and the students it enrolled) a new password and rewrites their part
 * of SEB_DEMO_LOGINS.md. Use it when a run stopped before writing the logins.
 */
import 'reflect-metadata';
import 'dotenv/config';
import { randomInt } from 'crypto';
import * as bcrypt from 'bcryptjs';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { NestFactory } from '@nestjs/core';
import { DataSource, In, IsNull } from 'typeorm';
import { AppModule } from '../../app.module';
import { ProfileType } from '../../common/enums/profile-type.enum';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { AcademicStream } from '../../modules/academics/entities/academic-stream.entity';
import { AcademicTerm } from '../../modules/academics/entities/academic-term.entity';
import { AcademicYear } from '../../modules/academics/entities/academic-year.entity';
import { ClassLevel } from '../../modules/academics/entities/class-level.entity';
import { HomeroomAssignment } from '../../modules/academics/entities/homeroom-assignment.entity';
import { Section } from '../../modules/academics/entities/section.entity';
import { SectionEnrollment } from '../../modules/academics/entities/section-enrollment.entity';
import { Subject } from '../../modules/academics/entities/subject.entity';
import { TeacherAssignment } from '../../modules/academics/entities/teacher-assignment.entity';
import { AcademicTermType } from '../../modules/academics/enums/academic-term-type.enum';
import { TeacherAssignmentRole } from '../../modules/academics/enums/teacher-assignment-role.enum';
import { InviteRegistrationService } from '../../modules/auth/services/invite-registration.service';
import { InviteCodesService } from '../../modules/invite-codes/invite-codes.service';
import { Role } from '../../modules/roles/entities/role.entity';
import { School } from '../../modules/schools/entities/school.entity';
import { Student } from '../../modules/students/entities/student.entity';
import { StudentAccountsService } from '../../modules/students/services/student-accounts.service';
import { StudentProfile } from '../../modules/users/entities/student-profile.entity';
import { User } from '../../modules/users/entities/user.entity';
import { UserManagementService } from '../../modules/users/services/user-management.service';

const SCHOOL_CODE = (process.env.DEMO_SCHOOL_CODE ?? 'SEBDEMO').toUpperCase();
const LOGINS_FILE = join(process.cwd(), 'SEB_DEMO_LOGINS.md');
const STUDENTS_PER_SECTION = 5;

const SUBJECTS: Array<[name: string, code: string]> = [
  ['Mathematics', 'MATH'],
  ['English', 'ENG'],
  ['Amharic', 'AMH'],
  ['Physics', 'PHYS'],
  ['Chemistry', 'CHEM'],
  ['Biology', 'BIO'],
  ['History', 'HIST'],
  ['Geography', 'GEO'],
  ['Civics', 'CIV'],
  ['ICT', 'ICT'],
  ['Physical Education', 'PE'],
];

/** Grades, their sections, and the stream of each section (11–12 split). */
const GRADES: Array<{
  name: string;
  sections: Array<{ name: string; room: string; stream?: 'NAT' | 'SOC' }>;
}> = [
  {
    name: 'Grade 9',
    sections: [
      { name: 'A', room: 'Room 901' },
      { name: 'B', room: 'Room 902' },
    ],
  },
  {
    name: 'Grade 10',
    sections: [
      { name: 'A', room: 'Lab 1' },
      { name: 'B', room: 'Room 1002' },
    ],
  },
  {
    name: 'Grade 11',
    sections: [
      { name: 'A', room: 'Room 1101', stream: 'NAT' },
      { name: 'B', room: 'Room 1102', stream: 'SOC' },
    ],
  },
  {
    name: 'Grade 12',
    sections: [
      { name: 'A', room: 'Room 1201', stream: 'NAT' },
      { name: 'B', room: 'Room 1202', stream: 'SOC' },
    ],
  },
];

const STREAMS = {
  NAT: { name: 'Natural Science', drop: ['HIST', 'GEO'] },
  SOC: { name: 'Social Science', drop: ['PHYS', 'CHEM', 'BIO'] },
} as const;

/** Each teacher and the subject codes they teach (in every section that has them). */
const TEACHERS: Array<{ first: string; last: string; subjects: string[] }> = [
  { first: 'Meron', last: 'Haile', subjects: ['MATH'] },
  { first: 'Yonas', last: 'Bekele', subjects: ['ENG'] },
  { first: 'Lidya', last: 'Mekonnen', subjects: ['AMH', 'CIV'] },
  { first: 'Henok', last: 'Desta', subjects: ['PHYS', 'ICT'] },
  { first: 'Hana', last: 'Girma', subjects: ['CHEM', 'BIO'] },
  { first: 'Samuel', last: 'Tadesse', subjects: ['HIST', 'GEO'] },
  { first: 'Dawit', last: 'Assefa', subjects: ['PE'] },
];

const FIRST_NAMES = [
  ['Abel', 'Male'],
  ['Bethlehem', 'Female'],
  ['Kidus', 'Male'],
  ['Mahlet', 'Female'],
  ['Nahom', 'Male'],
  ['Ruth', 'Female'],
  ['Eyob', 'Male'],
  ['Selam', 'Female'],
  ['Biruk', 'Male'],
  ['Tsion', 'Female'],
  ['Robel', 'Male'],
  ['Hiwot', 'Female'],
  ['Fitsum', 'Male'],
  ['Meklit', 'Female'],
  ['Natnael', 'Male'],
  ['Eden', 'Female'],
  ['Yared', 'Male'],
  ['Saron', 'Female'],
  ['Mikias', 'Male'],
  ['Liya', 'Female'],
] as const;
const LAST_NAMES = [
  'Getachew',
  'Wolde',
  'Negash',
  'Ayele',
  'Mulugeta',
  'Kassa',
  'Abebe',
  'Tilahun',
  'Lemma',
  'Worku',
  'Shiferaw',
  'Yohannes',
  'Bekele',
  'Gebre',
  'Demissie',
];

/** Parents and the admission numbers of their children. */
const PARENTS: Array<{ first: string; last: string; children: string[] }> = [
  { first: 'Tigist', last: 'Kebede', children: ['SEB-0001'] },
  { first: 'Alemayehu', last: 'Tesfaye', children: ['SEB-0002', 'SEB-0004'] },
  { first: 'Senait', last: 'Alemu', children: ['SEB-0003'] },
];

function password(length = 12): string {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const chars = [
    letters[randomInt(letters.length)],
    digits[randomInt(digits.length)],
  ];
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

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  const ds = app.get(DataSource);
  const repo = <T extends object>(e: new () => T) => ds.getRepository<T>(e);
  const logins: string[] = [];
  const counts: Record<string, number> = {};
  const created = (what: string) => (counts[what] = (counts[what] ?? 0) + 1);

  try {
    const school = await repo(School).findOne({
      where: { schoolCode: SCHOOL_CODE },
    });
    if (!school)
      throw new Error(
        `No school with code ${SCHOOL_CODE}. Run npm run seed:seb-demo first.`,
      );
    const owner = await repo(User).findOne({
      where: { schoolId: school.id },
      order: { createdAt: 'ASC' },
    });
    if (!owner) throw new Error('The demo school has no principal account.');
    const year = await repo(AcademicYear).findOne({
      where: { schoolId: school.id, isCurrent: true },
    });
    if (!year) throw new Error('The demo school has no current academic year.');
    const base = {
      schoolId: school.id,
      status: RecordStatus.ACTIVE,
      createdById: owner.id,
    };

    // 1. Terms 2 and 3 after the existing Term 1.
    const terms = await repo(AcademicTerm).find({
      where: { academicYearId: year.id },
    });
    for (const [code, name, sortOrder, from, to] of [
      ['T2', 'Term 2', 2, 91, 200],
      ['T3', 'Term 3', 3, 201, 300],
    ] as const) {
      if (terms.some((t) => t.code === code)) continue;
      await repo(AcademicTerm).save(
        repo(AcademicTerm).create({
          ...base,
          academicYearId: year.id,
          name,
          code,
          type: AcademicTermType.CUSTOM,
          sortOrder,
          startDate: isoDate(from),
          endDate: isoDate(to),
          isCurrent: false,
        }),
      );
      created('terms');
    }

    // 2. Subjects.
    const subjects = new Map<string, Subject>();
    for (const [name, code] of SUBJECTS) {
      let subject = await repo(Subject).findOne({
        where: { schoolId: school.id, code },
      });
      if (!subject) {
        subject = await repo(Subject).save(
          repo(Subject).create({ ...base, name, code }),
        );
        created('subjects');
      }
      subjects.set(code, subject);
    }

    // 3. Grades, streams and sections.
    const sections: Array<{
      section: Section;
      grade: ClassLevel;
      subjectCodes: string[];
    }> = [];
    for (const g of GRADES) {
      let grade = await repo(ClassLevel).findOne({
        where: { schoolId: school.id, name: g.name },
      });
      if (!grade) {
        grade = await repo(ClassLevel).save(
          repo(ClassLevel).create({ ...base, name: g.name }),
        );
        created('grades');
      }
      for (const s of g.sections) {
        let streamId: string | null = null;
        let drop: readonly string[] = [];
        if (s.stream) {
          const info = STREAMS[s.stream];
          drop = info.drop;
          let stream = await repo(AcademicStream).findOne({
            where: {
              schoolId: school.id,
              classLevelId: grade.id,
              code: s.stream,
            },
          });
          if (!stream) {
            stream = await repo(AcademicStream).save(
              repo(AcademicStream).create({
                ...base,
                classLevelId: grade.id,
                name: info.name,
                code: s.stream,
              }),
            );
            created('streams');
          }
          streamId = stream.id;
        }
        let section = await repo(Section).findOne({
          where: { schoolId: school.id, classLevelId: grade.id, name: s.name },
        });
        if (!section) {
          section = await repo(Section).save(
            repo(Section).create({
              ...base,
              classLevelId: grade.id,
              name: s.name,
              roomNumber: s.room,
              streamId,
            }),
          );
          created('sections');
        }
        sections.push({
          section,
          grade,
          subjectCodes: SUBJECTS.map(([, code]) => code).filter(
            (c) => !drop.includes(c),
          ),
        });
      }
    }

    // 4. Teachers, registered through STAFF invite codes with the Teacher role.
    const teacherRole = await repo(Role).findOne({
      where: { schoolId: school.id, name: 'Teacher' },
    });
    const homeroomRole = await repo(Role).findOne({
      where: { schoolId: school.id, name: 'Homeroom Teacher' },
    });
    if (!teacherRole) throw new Error('The demo school has no Teacher role.');
    const invites = app.get(InviteCodesService);
    const registration = app.get(InviteRegistrationService);
    const domain = `${SCHOOL_CODE.toLowerCase()}.example.com`;

    const teacherLogins: string[] = [];
    const teachers = new Map<string, User>();
    for (const t of TEACHERS) {
      const email = `${t.first}.${t.last}@${domain}`.toLowerCase();
      let user = await repo(User).findOne({ where: { email } });
      if (!user) {
        const roleIds = [
          teacherRole.id,
          ...(homeroomRole ? [homeroomRole.id] : []),
        ];
        const invite = await invites.generate(school.id, owner.id, {
          roleIds,
          profileType: ProfileType.STAFF,
          maxUses: 1,
        });
        const pw = password(12);
        await registration.registerWithCode({
          inviteCode: (invite as { code: string }).code,
          email,
          password: pw,
          firstName: t.first,
          lastName: t.last,
        });
        user = await repo(User).findOneOrFail({ where: { email } });
        teacherLogins.push(
          `| ${t.first} ${t.last} | ${t.subjects.map((c) => subjects.get(c)!.name).join(', ')} | \`${email}\` | \`${pw}\` |`,
        );
        created('teachers');
      }
      teachers.set(`${t.first} ${t.last}`, user);
    }

    // 5. Teacher assignments (whole year) and one homeroom teacher per section.
    const teacherFor = (code: string) => {
      const t = TEACHERS.find((x) => x.subjects.includes(code))!;
      return teachers.get(`${t.first} ${t.last}`)!;
    };
    for (const [index, { section, subjectCodes }] of sections.entries()) {
      for (const code of subjectCodes) {
        const teacher = teacherFor(code);
        const subject = subjects.get(code)!;
        const exists = await repo(TeacherAssignment).exists({
          where: {
            teacher: { id: teacher.id },
            subject: { id: subject.id },
            section: { id: section.id },
            academicYear: { id: year.id },
          },
        });
        if (exists) continue;
        await repo(TeacherAssignment).save(
          repo(TeacherAssignment).create({
            teacher: { id: teacher.id },
            subject: { id: subject.id },
            section: { id: section.id },
            academicYear: { id: year.id },
            academicTerm: null,
            role: TeacherAssignmentRole.PRIMARY,
            status: RecordStatus.ACTIVE,
          }),
        );
        created('teacher assignments');
      }
      const hasHomeroom = await repo(HomeroomAssignment).exists({
        where: {
          sectionId: section.id,
          academicYearId: year.id,
          academicTermId: IsNull(),
        },
      });
      if (!hasHomeroom) {
        const t = TEACHERS[index % TEACHERS.length];
        await repo(HomeroomAssignment).save(
          repo(HomeroomAssignment).create({
            ...base,
            teacherId: teachers.get(`${t.first} ${t.last}`)!.id,
            sectionId: section.id,
            academicYearId: year.id,
          }),
        );
        created('homeroom teachers');
      }
    }

    // 6. Students: fill every section up to STUDENTS_PER_SECTION, each with a login.
    const studentLogins: string[] = [];
    const accounts = app.get(StudentAccountsService);
    let nextNumber =
      (await repo(Student).count({
        where: { schoolId: school.id },
        withDeleted: true,
      })) + 1;
    let nameIndex = 0;
    for (const { section, grade } of sections) {
      const enrolled = await repo(SectionEnrollment).count({
        where: { sectionId: section.id, academicYearId: year.id },
      });
      for (let i = enrolled; i < STUDENTS_PER_SECTION; i++) {
        let admission = `SEB-${String(nextNumber).padStart(4, '0')}`;
        while (
          await repo(Student).exists({
            where: { schoolId: school.id, admissionNumber: admission },
          })
        ) {
          nextNumber++;
          admission = `SEB-${String(nextNumber).padStart(4, '0')}`;
        }
        nextNumber++;
        const [firstName, gender] = FIRST_NAMES[nameIndex % FIRST_NAMES.length];
        const lastName = LAST_NAMES[(nameIndex * 7) % LAST_NAMES.length];
        nameIndex++;
        const age =
          15 + Number.parseInt(grade.name.replace(/\D/g, ''), 10) - 10;
        const student = await repo(Student).save(
          repo(Student).create({
            ...base,
            firstName,
            lastName,
            gender,
            admissionNumber: admission,
            dateOfBirth: `${new Date().getFullYear() - age}-${String((nameIndex % 12) + 1).padStart(2, '0')}-10`,
            enrollmentDate: isoDate(-60),
            entryAcademicYearId: year.id,
            entryClassLevelId: grade.id,
          }),
        );
        await repo(SectionEnrollment).save(
          repo(SectionEnrollment).create({
            ...base,
            studentId: student.id,
            sectionId: section.id,
            academicYearId: year.id,
          }),
        );
        const pw = password(10);
        await accounts.createAccount(school.id, owner.id, student.id, {
          password: pw,
          mustChangePassword: false,
        });
        studentLogins.push(
          `| ${firstName} ${lastName} | ${grade.name} ${section.name} | \`${admission}\` | \`${pw}\` |`,
        );
        created('students');
      }
    }

    // 7. Parents, registered through PARENT invite codes, linked to their children.
    const parentRole = await repo(Role).findOne({
      where: { schoolId: school.id, name: 'Parent' },
    });
    const users = app.get(UserManagementService);
    const parentLogins: string[] = [];
    for (const p of PARENTS) {
      const email = `${p.first}.${p.last}@${domain}`.toLowerCase();
      if (await repo(User).exists({ where: { email } })) continue;
      const children = await Promise.all(
        p.children.map((admissionNumber) =>
          repo(Student).findOneOrFail({
            where: { schoolId: school.id, admissionNumber },
          }),
        ),
      );
      const invite = await invites.generate(school.id, owner.id, {
        roleIds: parentRole ? [parentRole.id] : undefined,
        roleId: parentRole?.id,
        profileType: ProfileType.PARENT,
        linkedStudentId: children[0].id,
        maxUses: 1,
      });
      const pw = password(12);
      await registration.registerWithCode({
        inviteCode: (invite as { code: string }).code,
        email,
        password: pw,
        firstName: p.first,
        lastName: p.last,
      });
      const user = await repo(User).findOneOrFail({ where: { email } });
      for (const child of children.slice(1)) {
        await users.linkStudentToParent(school.id, user.id, child.id);
      }
      parentLogins.push(
        `| ${p.first} ${p.last} | ${children.map((c) => `${c.firstName} ${c.lastName}`).join(', ')} | \`${email}\` | \`${pw}\` |`,
      );
      created('parents');
    }

    // 8. Optional: new passwords for every account this script manages.
    const reset = process.env.RESET_DEMO_PASSWORDS === '1';
    if (reset) {
      const setPassword = async (userId: string) => {
        const pw = password(12);
        await repo(User).update(userId, {
          passwordHash: await bcrypt.hash(pw, 10),
          mustChangePassword: false,
        });
        await repo(User).increment({ id: userId }, 'tokenVersion', 1);
        return pw;
      };
      teacherLogins.length = 0;
      for (const t of TEACHERS) {
        const user = teachers.get(`${t.first} ${t.last}`)!;
        const subjectNames = t.subjects
          .map((c) => subjects.get(c)!.name)
          .join(', ');
        teacherLogins.push(
          `| ${t.first} ${t.last} | ${subjectNames} | \`${user.email}\` | \`${await setPassword(user.id)}\` |`,
        );
      }
      parentLogins.length = 0;
      for (const p of PARENTS) {
        const email = `${p.first}.${p.last}@${domain}`.toLowerCase();
        const user = await repo(User).findOneOrFail({ where: { email } });
        const children = await repo(Student).find({
          where: { schoolId: school.id, admissionNumber: In(p.children) },
        });
        parentLogins.push(
          `| ${p.first} ${p.last} | ${children.map((c) => `${c.firstName} ${c.lastName}`).join(', ')} | \`${email}\` | \`${await setPassword(user.id)}\` |`,
        );
      }
      // Students in this script's sections, except the three made by seed:seb-demo.
      studentLogins.length = 0;
      for (const { section, grade } of sections) {
        const enrolments = await repo(SectionEnrollment).find({
          where: { sectionId: section.id, academicYearId: year.id },
        });
        const students = await repo(Student).find({
          where: { id: In(enrolments.map((e) => e.studentId)) },
          order: { admissionNumber: 'ASC' },
        });
        for (const student of students) {
          if (
            ['SEB-0001', 'SEB-0002', 'SEB-0003'].includes(
              student.admissionNumber,
            )
          )
            continue;
          const profile = await repo(StudentProfile).findOne({
            where: { studentId: student.id },
          });
          if (!profile) continue;
          studentLogins.push(
            `| ${student.firstName} ${student.lastName} | ${grade.name} ${section.name} | \`${student.admissionNumber}\` | \`${await setPassword(profile.userId)}\` |`,
          );
        }
      }
      // Drop earlier "More demo logins" sections; the full list is written below.
      if (existsSync(LOGINS_FILE)) {
        const text = readFileSync(LOGINS_FILE, 'utf8');
        const cut = text.indexOf('\n## More demo logins');
        if (cut >= 0) writeFileSync(LOGINS_FILE, text.slice(0, cut), 'utf8');
      }
    }

    // 9. Hand-over: append the new logins (git-ignored file).
    if (teacherLogins.length || studentLogins.length || parentLogins.length) {
      logins.push(
        '',
        `## More demo logins (added ${new Date().toISOString().slice(0, 10)} by \`npm run seed:demo-extras\`)`,
        '',
      );
      if (teacherLogins.length) {
        logins.push(
          '### Teachers (Staff & parents tab)',
          '',
          '| Teacher | Teaches | Email | Password |',
          '|---|---|---|---|',
          ...teacherLogins,
          '',
        );
      }
      if (parentLogins.length) {
        logins.push(
          '### Parents (Staff & parents tab)',
          '',
          '| Parent | Children | Email | Password |',
          '|---|---|---|---|',
          ...parentLogins,
          '',
        );
      }
      if (studentLogins.length) {
        logins.push(
          `### Students (Student tab, school code \`${SCHOOL_CODE}\`)`,
          '',
          '| Student | Class | Admission number | Password |',
          '|---|---|---|---|',
          ...studentLogins,
          '',
        );
      }
      appendFileSync(LOGINS_FILE, logins.join('\n'), 'utf8');
    }

    console.log(`Demo school ${SCHOOL_CODE} filled out.`);
    console.log(
      Object.keys(counts).length
        ? counts
        : 'Nothing new: everything already existed.',
    );
    if (logins.length) console.log('New logins appended to', LOGINS_FILE);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
