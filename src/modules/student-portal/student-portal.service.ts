import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { SectionEnrollment } from '../academics/entities/section-enrollment.entity';
import { StudentProfile } from '../users/entities/student-profile.entity';

@Injectable()
export class StudentPortalService {
  constructor(
    @InjectRepository(StudentProfile)
    private readonly profilesRepo: Repository<StudentProfile>,
    @InjectRepository(SectionEnrollment)
    private readonly enrollmentsRepo: Repository<SectionEnrollment>,
  ) {}

  /** The signed-in student's own record and section enrollments. */
  async me(user: CurrentUser) {
    const profile = await this.getProfileOrThrow(user);
    const student = profile.student;

    const enrollments = await this.enrollmentsRepo.find({
      where: {
        studentId: student.id,
        schoolId: user.schoolId,
        deletedAt: IsNull(),
      },
      relations: {
        academicYear: true,
        section: { classLevel: true, stream: true },
      },
    });
    enrollments.sort((a, b) =>
      (b.academicYear?.startDate ?? '').localeCompare(
        a.academicYear?.startDate ?? '',
      ),
    );

    const toEnrollment = (e: SectionEnrollment) => ({
      id: e.id,
      academicYear: e.academicYear
        ? {
            id: e.academicYear.id,
            name: e.academicYear.name,
            isCurrent: e.academicYear.isCurrent,
          }
        : null,
      section: e.section
        ? {
            id: e.section.id,
            name: e.section.name,
            classLevel: e.section.classLevel
              ? { id: e.section.classLevel.id, name: e.section.classLevel.name }
              : null,
            stream: e.section.stream
              ? { id: e.section.stream.id, name: e.section.stream.name }
              : null,
          }
        : null,
    });

    const current = enrollments.find((e) => e.academicYear?.isCurrent) ?? null;

    return {
      student: {
        id: student.id,
        firstName: student.firstName,
        lastName: student.lastName,
        admissionNumber: student.admissionNumber,
        dateOfBirth: student.dateOfBirth,
        gender: student.gender ?? null,
        enrollmentDate: student.enrollmentDate ?? null,
      },
      currentEnrollment: current ? toEnrollment(current) : null,
      enrollments: enrollments.map(toEnrollment),
    };
  }

  private async getProfileOrThrow(user: CurrentUser) {
    const profile = await this.profilesRepo.findOne({
      where: {
        userId: user.userId,
        schoolId: user.schoolId,
        deletedAt: IsNull(),
      },
      relations: { student: true },
    });
    if (!profile?.student || profile.student.deletedAt) {
      throw new ForbiddenException(
        'No student record is linked to this account',
      );
    }
    return profile;
  }
}
