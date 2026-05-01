import { Injectable } from '@nestjs/common';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';

@Injectable()
export class StudentsService {
  create(createStudentDto: CreateStudentDto) {
    return {
      message: 'This action adds a new student',
      data: createStudentDto,
    };
  }

  findAll() {
    return `This action returns all students`;
  }

  findOne(id: number) {
    return `This action returns a #${id} student`;
  }

  update(id: number, updateStudentDto: UpdateStudentDto) {
    return {
      message: `This action updates a #${id} student`,
      data: updateStudentDto,
    };
  }

  remove(id: number) {
    return `This action removes a #${id} student`;
  }
}
