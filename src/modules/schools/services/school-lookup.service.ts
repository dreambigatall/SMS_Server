import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { School } from '../entities/school.entity';

@Injectable()
export class SchoolLookupService {
  constructor(
    @InjectRepository(School) private readonly schoolsRepo: Repository<School>,
  ) {}

  async findByIdOrThrow(id: string) {
    const school = await this.schoolsRepo.findOne({ where: { id } });
    if (!school) throw new NotFoundException('School not found');
    return school;
  }
}
