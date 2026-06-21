import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { ClassLevel } from '../entities/class-level.entity';
import { CreateClassLevelDto } from './dto/create-class-level.dto';
import { UpdateClassLevelDto } from './dto/update-class-level.dto';
import { RecordStatus } from '../../../common/enums/record-status.enum';
import { assertNoDependencies } from '../../../common/database/dependency-checks';

@Injectable()
export class ClassLevelsService {
  constructor(
    @InjectRepository(ClassLevel)
    private readonly classLevelsRepo: Repository<ClassLevel>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async create(schoolId: string, dto: CreateClassLevelDto) {
    const row = this.classLevelsRepo.create({
      schoolId,
      name: dto.name,
      status: RecordStatus.ACTIVE,
    });
    return this.classLevelsRepo.save(row);
  }

  async findAll(schoolId: string) {
    return this.classLevelsRepo.find({
      where: { schoolId },
      order: { name: 'ASC' },
      relations: { sections: true },
    });
  }

  async findOne(schoolId: string, id: string) {
    const row = await this.classLevelsRepo.findOne({
      where: { id, schoolId },
      relations: { sections: true },
    });
    if (!row) throw new NotFoundException('Class level not found');
    return row;
  }

  async update(schoolId: string, id: string, dto: UpdateClassLevelDto) {
    const row = await this.classLevelsRepo.findOne({ where: { id, schoolId } });
    if (!row) throw new NotFoundException('Class level not found');
    row.name = dto.name ?? row.name;
    return this.classLevelsRepo.save(row);
  }

  async remove(schoolId: string, id: string) {
    await this.findOne(schoolId, id);
    await assertNoDependencies(
      this.dataSource,
      [
        {
          name: 'sections',
          table: 'sections',
          where: `"classLevelId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'academic_streams',
          table: 'academic_streams',
          where: `"classLevelId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
        {
          name: 'result_formulas',
          table: 'result_formulas',
          where: `"classLevelId" = $1 AND "deletedAt" IS NULL`,
          params: [id],
        },
      ],
      'Class level cannot be deleted because dependent academic records exist',
    );
    const result = await this.classLevelsRepo.softDelete({ id, schoolId });
    if (!result.affected) throw new NotFoundException('Class level not found');
    return { deleted: true };
  }
}
