import { ConflictException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { StudentsService } from './students.service';
import { Student } from './entities/student.entity';

type MockRepo = Partial<Record<keyof Repository<Student>, jest.Mock>>;

describe('StudentsService', () => {
  let service: StudentsService;
  let repo: MockRepo;

  beforeEach(() => {
    repo = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      delete: jest.fn(),
    };

    service = new StudentsService(repo as unknown as Repository<Student>);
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
    repo.find!.mockResolvedValue([]);

    await service.findAll('school-1');

    expect(repo.find).toHaveBeenCalledWith({
      where: { schoolId: 'school-1' },
      order: { createdAt: 'DESC' },
    });
  });

  it('uses school scoping when reading one student', async () => {
    repo.findOne!.mockResolvedValue({ id: 'student-1' });

    await service.findOne('school-1', 'student-1');

    expect(repo.findOne).toHaveBeenCalledWith({
      where: { id: 'student-1', schoolId: 'school-1' },
    });
  });

  it('rejects reading a student outside the current school scope', async () => {
    repo.findOne!.mockResolvedValue(null);

    await expect(service.findOne('school-1', 'student-1')).rejects.toThrow(
      new NotFoundException('Student not found'),
    );
  });

  it('uses school scoping when deleting a student', async () => {
    repo.delete!.mockResolvedValue({ affected: 1 });

    await expect(service.remove('school-1', 'student-1')).resolves.toEqual({
      deleted: true,
    });
    expect(repo.delete).toHaveBeenCalledWith({
      id: 'student-1',
      schoolId: 'school-1',
    });
  });
});
