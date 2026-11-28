import { ConflictException, NotFoundException } from '@nestjs/common';
import { IsNull, Repository } from 'typeorm';
import { AppBadRequestException } from '../../common/errors/app-exceptions';
import { StudentsService } from './students.service';
import { Student } from './entities/student.entity';
import { PaginationService } from '../../common/services/pagination.service';

type MockRepo = Partial<Record<keyof Repository<Student>, jest.Mock>>;

describe('StudentsService', () => {
  let service: StudentsService;
  let repo: MockRepo;
  let dependencyRepo: { count: jest.Mock };
  let paginationService: Pick<PaginationService, 'paginate'>;
  let studentAccountsService: { removeForDeletedStudent: jest.Mock };

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      softDelete: jest.fn(),
      createQueryBuilder: jest.fn(),
    };
    dependencyRepo = { count: jest.fn().mockResolvedValue(0) };
    paginationService = {
      paginate: jest.fn().mockResolvedValue({ data: [], meta: {} }),
    };

    studentAccountsService = { removeForDeletedStudent: jest.fn() };

    service = new StudentsService(
      repo as unknown as Repository<Student>,
      { findOne: jest.fn().mockResolvedValue({ id: 'year-1' }) } as never,
      { findOne: jest.fn().mockResolvedValue({ id: 'level-1' }) } as never,
      { findOne: jest.fn().mockResolvedValue({ id: 'stream-1' }) } as never,
      dependencyRepo as never,
      dependencyRepo as never,
      dependencyRepo as never,
      dependencyRepo as never,
      dependencyRepo as never,
      paginationService as PaginationService,
      studentAccountsService as never,
    );
  });

  it('creates a student within the current school', async () => {
    const dto = {
      firstName: 'Ada',
      lastName: 'Lovelace',
      admissionNumber: 'ADM-1',
      dateOfBirth: '2008-01-01',
      gender: 'Female',
      enrollmentDate: '2024-01-15',
    };
    const entity = { schoolId: 'school-1', ...dto };

    repo.create!.mockReturnValue(entity);
    repo.save!.mockResolvedValue({ id: 'student-1', ...entity });

    await expect(service.create('school-1', dto)).resolves.toEqual({
      id: 'student-1',
      ...entity,
    });
    expect(repo.create).toHaveBeenCalledWith({
      schoolId: 'school-1',
      ...dto,
      entryAcademicYearId: null,
      entryClassLevelId: null,
      entryStreamId: null,
    });
  });

  it('maps duplicate admission numbers to a conflict error', async () => {
    repo.create!.mockReturnValue({});
    repo.save!.mockRejectedValue({ code: '23505' });

    await expect(
      service.create('school-1', {
        firstName: 'Ada',
        lastName: 'Lovelace',
        admissionNumber: 'ADM-1',
        dateOfBirth: '2008-01-01',
      }),
    ).rejects.toThrow(
      new ConflictException('Admission number already exists in this school'),
    );
  });

  it('reads students only from the current school', async () => {
    const qb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
    };
    repo.createQueryBuilder!.mockReturnValue(qb);

    await service.findAll('school-1', {});

    expect(repo.createQueryBuilder).toHaveBeenCalledWith('student');
    expect(qb.leftJoinAndSelect).toHaveBeenCalledWith(
      'student.entryAcademicYear',
      'entryAcademicYear',
    );
    expect(qb.leftJoinAndSelect).toHaveBeenCalledWith(
      'student.entryClassLevel',
      'entryClassLevel',
    );
    expect(qb.leftJoinAndSelect).toHaveBeenCalledWith(
      'student.entryStream',
      'entryStream',
    );
    expect(qb.where).toHaveBeenCalledWith('student.schoolId = :schoolId', {
      schoolId: 'school-1',
    });
    expect(qb.andWhere).toHaveBeenCalledWith('student.deletedAt IS NULL');
    expect(paginationService.paginate).toHaveBeenCalledWith(
      qb,
      {},
      {
        defaultSortBy: 'student.createdAt',
      },
    );
  });

  it('uses school scoping when reading one student', async () => {
    repo.findOne!.mockResolvedValue({ id: 'student-1' });

    await service.findOne('school-1', 'student-1');

    expect(repo.findOne).toHaveBeenCalledWith({
      where: { id: 'student-1', schoolId: 'school-1', deletedAt: IsNull() },
      relations: {
        entryAcademicYear: true,
        entryClassLevel: true,
        entryStream: true,
      },
    });
  });

  it('rejects reading a student outside the current school scope', async () => {
    repo.findOne!.mockResolvedValue(null);

    await expect(service.findOne('school-1', 'student-1')).rejects.toThrow(
      new NotFoundException('Student not found'),
    );
  });

  it('uses school scoping when deleting a student', async () => {
    repo.findOne!.mockResolvedValue({ id: 'student-1' });
    repo.softDelete!.mockResolvedValue({ affected: 1 });

    await expect(service.remove('school-1', 'student-1')).resolves.toEqual({
      deleted: true,
    });
    expect(repo.softDelete).toHaveBeenCalledWith({
      id: 'student-1',
      schoolId: 'school-1',
    });
    expect(studentAccountsService.removeForDeletedStudent).toHaveBeenCalledWith(
      'school-1',
      'student-1',
    );
  });

  it('rejects delete when academic history exists', async () => {
    repo.findOne!.mockResolvedValue({ id: 'student-1' });
    dependencyRepo.count.mockResolvedValueOnce(1);

    await expect(service.remove('school-1', 'student-1')).rejects.toThrow(
      AppBadRequestException,
    );
    expect(repo.softDelete).not.toHaveBeenCalled();
    expect(
      studentAccountsService.removeForDeletedStudent,
    ).not.toHaveBeenCalled();
  });
});
