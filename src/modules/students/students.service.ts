import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { Repository } from 'typeorm';
import { Student } from './entities/student.entity';

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(Student)
    private readonly studentsRepo: Repository<Student>,
  ) {}

  async create(schoolId: string, createStudentDto: CreateStudentDto) {
    const student = this.studentsRepo.create({
      schoolId,
      firstName: createStudentDto.firstName,
      lastName: createStudentDto.lastName,
      admissionNumber: createStudentDto.admissionNumber,
      dateOfBirth: createStudentDto.dateOfBirth,
      gender: createStudentDto.gender ?? null,
      enrollmentDate: createStudentDto.enrollmentDate ?? null,
    });

    try {
      return await this.studentsRepo.save(student);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Admission number already exists in this school',
        );
      }
      throw err;
    }
  }

  async findAll(schoolId: string) {
    return await this.studentsRepo.find({
      where: { schoolId },
      order: { createdAt: 'DESC' },
    });
  }

  async findOne(schoolId: string, id: string) {
    const student = await this.studentsRepo.findOne({ where: { id, schoolId } });
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  async update(schoolId: string, id: string, updateStudentDto: UpdateStudentDto) {
    const student = await this.studentsRepo.findOne({ where: { id, schoolId } });
    if (!student) throw new NotFoundException('Student not found');

    student.firstName = updateStudentDto.firstName ?? student.firstName;
    student.lastName = updateStudentDto.lastName ?? student.lastName;
    student.admissionNumber =
      updateStudentDto.admissionNumber ?? student.admissionNumber;
    student.dateOfBirth = updateStudentDto.dateOfBirth ?? student.dateOfBirth;
    student.gender = updateStudentDto.gender ?? student.gender ?? null;
    student.enrollmentDate =
      updateStudentDto.enrollmentDate ?? student.enrollmentDate ?? null;

    try {
      return await this.studentsRepo.save(student);
    } catch (err: unknown) {
      if (
        err &&
        typeof err === 'object' &&
        'code' in err &&
        (err as { code?: unknown }).code === '23505'
      ) {
        throw new ConflictException(
          'Admission number already exists in this school',
        );
      }
      throw err;
    }
  }

  async remove(schoolId: string, id: string) {
    const result = await this.studentsRepo.delete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Student not found');
    return { deleted: true };
  }
}
