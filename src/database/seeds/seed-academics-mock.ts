import 'reflect-metadata';
import dataSource from '../data-source';
import { RecordStatus } from '../../common/enums/record-status.enum';
import { School } from '../../modules/schools/entities/school.entity';
import { User } from '../../modules/users/entities/user.entity';
import { Student } from '../../modules/students/entities/student.entity';
import { AcademicYear } from '../../modules/academics/entities/academic-year.entity';
import { AcademicTerm } from '../../modules/academics/entities/academic-term.entity';
import { AcademicStream } from '../../modules/academics/entities/academic-stream.entity';
import { ClassLevel } from '../../modules/academics/entities/class-level.entity';
import { Section } from '../../modules/academics/entities/section.entity';
import { Subject } from '../../modules/academics/entities/subject.entity';
import { TeacherAssignment } from '../../modules/academics/entities/teacher-assignment.entity';
import { HomeroomAssignment } from '../../modules/academics/entities/homeroom-assignment.entity';
import { SectionEnrollment } from '../../modules/academics/entities/section-enrollment.entity';
import { TeacherAssignmentRole } from '../../modules/academics/enums/teacher-assignment-role.enum';
import { AcademicTermType } from '../../modules/academics/enums/academic-term-type.enum';

const MOCK_YEAR_NAME = '2024-2025';

/** Optional: pin to one school; otherwise uses the first school row. */
const schoolIdFromEnv = process.env.MOCK_SCHOOL_ID?.trim();

async function seedAcademicsMock() {
  await dataSource.initialize();
  try {
    const schoolRepo = dataSource.getRepository(School);
    const userRepo = dataSource.getRepository(User);
    const yearRepo = dataSource.getRepository(AcademicYear);

    const school = schoolIdFromEnv
      ? await schoolRepo.findOne({ where: { id: schoolIdFromEnv } })
      : await schoolRepo.findOne({
          where: {},
          order: { createdAt: 'ASC' },
        });

    if (!school) {
      console.error(
        schoolIdFromEnv
          ? `No school found for MOCK_SCHOOL_ID=${schoolIdFromEnv}`
          : 'No school found in the database. Create a school first.',
      );
      process.exit(1);
    }

    const existingYear = await yearRepo.findOne({
      where: { schoolId: school.id, name: MOCK_YEAR_NAME },
    });
    if (existingYear) {
      console.log(
        `Skipped: academic year "${MOCK_YEAR_NAME}" already exists for school "${school.schoolName}" (${school.id}).`,
      );
      console.log(
        'Delete that year (and dependents) first, or change MOCK_YEAR_NAME in seed-academics-mock.ts.',
      );
      return;
    }

    const staffUsers = await userRepo
      .createQueryBuilder('u')
      .innerJoin('u.staffProfile', 'sp')
      .where('u.schoolId = :schoolId', { schoolId: school.id })
      .andWhere('u.status = :st', { st: RecordStatus.ACTIVE })
      .orderBy('u.createdAt', 'ASC')
      .getMany();

    const minStudents = 6;

    await dataSource.transaction(async (manager) => {
      await manager.update(
        AcademicYear,
        { schoolId: school.id },
        { isCurrent: false },
      );

      const year = manager.create(AcademicYear, {
        schoolId: school.id,
        name: MOCK_YEAR_NAME,
        startDate: '2024-09-01',
        endDate: '2025-06-30',
        isCurrent: true,
        status: RecordStatus.ACTIVE,
      });
      await manager.save(year);

      const [term1, term2] = await manager.save([
        manager.create(AcademicTerm, {
          schoolId: school.id,
          academicYearId: year.id,
          name: 'Term 1',
          type: AcademicTermType.TRIMESTER,
          code: 'T1',
          sortOrder: 1,
          startDate: '2024-09-01',
          endDate: '2024-12-20',
          isCurrent: true,
          status: RecordStatus.ACTIVE,
        }),
        manager.create(AcademicTerm, {
          schoolId: school.id,
          academicYearId: year.id,
          name: 'Term 2',
          type: AcademicTermType.TRIMESTER,
          code: 'T2',
          sortOrder: 2,
          startDate: '2025-01-06',
          endDate: '2025-03-28',
          status: RecordStatus.ACTIVE,
        }),
        manager.create(AcademicTerm, {
          schoolId: school.id,
          academicYearId: year.id,
          name: 'Term 3',
          type: AcademicTermType.TRIMESTER,
          code: 'T3',
          sortOrder: 3,
          startDate: '2025-04-14',
          endDate: '2025-06-30',
          status: RecordStatus.ACTIVE,
        }),
      ]);

      const grade10 = manager.create(ClassLevel, {
        schoolId: school.id,
        name: 'Grade 10',
        status: RecordStatus.ACTIVE,
      });
      await manager.save(grade10);

      const natural = await manager.save(
        manager.create(AcademicStream, {
          schoolId: school.id,
          classLevelId: grade10.id,
          name: 'Natural Science',
          code: 'NAT',
          description: 'Science-focused academic stream',
          status: RecordStatus.ACTIVE,
        }),
      );
      const social = await manager.save(
        manager.create(AcademicStream, {
          schoolId: school.id,
          classLevelId: grade10.id,
          name: 'Social Science',
          code: 'SOC',
          description: 'Social studies-focused academic stream',
          status: RecordStatus.ACTIVE,
        }),
      );

      const sectionA = manager.create(Section, {
        schoolId: school.id,
        classLevelId: grade10.id,
        streamId: natural.id,
        name: 'Section A',
        roomNumber: 'Room 101',
        status: RecordStatus.ACTIVE,
      });
      const sectionB = manager.create(Section, {
        schoolId: school.id,
        classLevelId: grade10.id,
        streamId: social.id,
        name: 'Section B',
        roomNumber: 'Room 102',
        status: RecordStatus.ACTIVE,
      });
      await manager.save([sectionA, sectionB]);

      const math = manager.create(Subject, {
        schoolId: school.id,
        name: 'Mathematics',
        code: 'MATH-101',
        status: RecordStatus.ACTIVE,
      });
      const bio = manager.create(Subject, {
        schoolId: school.id,
        name: 'Biology',
        code: 'BIO-101',
        status: RecordStatus.ACTIVE,
      });
      const history = manager.create(Subject, {
        schoolId: school.id,
        name: 'World History',
        code: 'HIST-101',
        status: RecordStatus.ACTIVE,
      });
      await manager.save([math, bio, history]);

      if (staffUsers.length >= 2) {
        const [t1, t2] = staffUsers;
        await manager.save(
          manager.create(HomeroomAssignment, {
            schoolId: school.id,
            teacherId: t1.id,
            sectionId: sectionA.id,
            academicYearId: year.id,
            status: RecordStatus.ACTIVE,
          }),
        );
        await manager.save(
          manager.create(HomeroomAssignment, {
            schoolId: school.id,
            teacherId: t2.id,
            sectionId: sectionB.id,
            academicYearId: year.id,
            status: RecordStatus.ACTIVE,
          }),
        );
        await manager.save(
          manager.create(TeacherAssignment, {
            teacher: { id: t1.id },
            subject: { id: math.id },
            section: { id: sectionA.id },
            academicYear: { id: year.id },
            academicTerm: { id: term1.id },
            role: TeacherAssignmentRole.PRIMARY,
            status: RecordStatus.ACTIVE,
          }),
        );
        await manager.save(
          manager.create(TeacherAssignment, {
            teacher: { id: t2.id },
            subject: { id: bio.id },
            section: { id: sectionB.id },
            academicYear: { id: year.id },
            academicTerm: { id: term2.id },
            role: TeacherAssignmentRole.PRIMARY,
            status: RecordStatus.ACTIVE,
          }),
        );
      } else if (staffUsers.length === 1) {
        const [t1] = staffUsers;
        await manager.save(
          manager.create(HomeroomAssignment, {
            schoolId: school.id,
            teacherId: t1.id,
            sectionId: sectionA.id,
            academicYearId: year.id,
            status: RecordStatus.ACTIVE,
          }),
        );
        await manager.save(
          manager.create(TeacherAssignment, {
            teacher: { id: t1.id },
            subject: { id: math.id },
            section: { id: sectionA.id },
            academicYear: { id: year.id },
            academicTerm: { id: term1.id },
            role: TeacherAssignmentRole.PRIMARY,
            status: RecordStatus.ACTIVE,
          }),
        );
        await manager.save(
          manager.create(TeacherAssignment, {
            teacher: { id: t1.id },
            subject: { id: bio.id },
            section: { id: sectionB.id },
            academicYear: { id: year.id },
            academicTerm: { id: term2.id },
            role: TeacherAssignmentRole.PRIMARY,
            status: RecordStatus.ACTIVE,
          }),
        );
        console.warn(
          'Note: Only one staff user found; assigned Math→10-A and Biology→10-B to the same teacher.',
        );
      } else {
        console.warn(
          'No active staff users with staff_profile for this school — skipped teacher assignments.',
        );
      }

      const stRepo = manager.getRepository(Student);
      let roster = await stRepo.find({
        where: { schoolId: school.id },
        order: { createdAt: 'ASC' },
      });
      if (roster.length < minStudents) {
        const need = minStudents - roster.length;
        const startIndex = roster.length;
        for (let i = 0; i < need; i++) {
          const n = startIndex + i + 1;
          const s = manager.create(Student, {
            schoolId: school.id,
            firstName: 'Mock',
            lastName: `Student${n}`,
            admissionNumber: `MOCK-SEED-${String(n).padStart(3, '0')}`,
            dateOfBirth: '2010-06-15',
            gender: 'X',
            status: RecordStatus.ACTIVE,
          });
          await manager.save(s);
          roster.push(s);
        }
      }

      const half = Math.ceil(roster.length / 2);
      const forA = roster.slice(0, half);
      const forB = roster.slice(half);

      for (const st of forA) {
        await manager.save(
          manager.create(SectionEnrollment, {
            schoolId: school.id,
            studentId: st.id,
            sectionId: sectionA.id,
            academicYearId: year.id,
            status: RecordStatus.ACTIVE,
          }),
        );
      }
      for (const st of forB) {
        await manager.save(
          manager.create(SectionEnrollment, {
            schoolId: school.id,
            studentId: st.id,
            sectionId: sectionB.id,
            academicYearId: year.id,
            status: RecordStatus.ACTIVE,
          }),
        );
      }
    });

    const summary = [
      `School: ${school.schoolName} (${school.id})`,
      `Academic year: ${MOCK_YEAR_NAME} (current)`,
      'Academic terms: Term 1, Term 2, Term 3 (customizable trimester example)',
      'Streams: Natural Science, Social Science',
      'Class: Grade 10 — Section A (Room 101), Section B (Room 102)',
      'Subjects: MATH-101, BIO-101, HIST-101',
      `Homeroom assignments: ${staffUsers.length ? 'created' : 'skipped (no staff)'}`,
      `Teacher assignments: ${staffUsers.length ? 'created (see users with staff profile)' : 'skipped (no staff)'}`,
      `Students enrolled: split across Section A & B (${minStudents} minimum ensured with MOCK-SEED-* if needed)`,
    ].join('\n');

    console.log('Academics mock seed completed.\n' + summary);
  } finally {
    await dataSource.destroy();
  }
}

seedAcademicsMock().catch((err) => {
  console.error(err);
  process.exit(1);
});
