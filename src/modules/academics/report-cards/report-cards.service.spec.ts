import { AppBadRequestException } from '../../../common/errors/app-exceptions';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ReportCardStatus } from './enums/report-card-status.enum';
import { ReportCardsService } from './report-cards.service';

describe('ReportCardsService', () => {
  let service: ReportCardsService;
  let enrollmentsRepo: { find: jest.Mock; findOne: jest.Mock };
  let publishedReportCardsRepo: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };

  const adminUser: CurrentUser = {
    userId: 'admin-1',
    schoolId: 'school-1',
    permissions: ['manage_result_rules'],
  };

  beforeEach(() => {
    enrollmentsRepo = { find: jest.fn(), findOne: jest.fn() };
    publishedReportCardsRepo = {
      findOne: jest.fn(),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 'report-1', ...value })),
    };

    service = new ReportCardsService(
      { findOne: jest.fn() } as never,
      enrollmentsRepo as never,
      { find: jest.fn(), findOne: jest.fn() } as never,
      { findOne: jest.fn() } as never,
      { find: jest.fn() } as never,
      { find: jest.fn() } as never,
      { find: jest.fn() } as never,
      { find: jest.fn() } as never,
      { find: jest.fn() } as never,
      publishedReportCardsRepo as never,
    );
  });

  it('skips incomplete students during bulk publish by default', async () => {
    enrollmentsRepo.find.mockResolvedValue([
      { studentId: 'student-1', student: { id: 'student-1' } },
      { studentId: 'student-2', student: { id: 'student-2' } },
    ]);
    publishedReportCardsRepo.findOne.mockResolvedValue(null);
    jest
      .spyOn(service, 'preview')
      .mockResolvedValueOnce({
        summary: { isComplete: true },
        enrollment: { sectionId: 'section-1' },
      } as never)
      .mockResolvedValueOnce({
        summary: { isComplete: false },
        enrollment: { sectionId: 'section-1' },
      } as never);

    const publishOneSpy = jest
      .spyOn(service as never, 'publishOne' as never)
      .mockResolvedValue({ id: 'report-1' } as never);

    const result = await service.publishBulk(adminUser, {
      sectionId: 'section-1',
      academicYearId: 'year-1',
    });

    expect(result.summary.publishedCount).toBe(1);
    expect(result.summary.skippedIncompleteCount).toBe(1);
    expect(publishOneSpy).toHaveBeenCalledTimes(1);
  });

  it('blocks single publish when preview is incomplete', async () => {
    jest.spyOn(service, 'preview').mockResolvedValue({
      summary: { isComplete: false },
      enrollment: { sectionId: 'section-1' },
    } as never);

    await expect(
      service.publish(adminUser, {
        studentId: 'student-1',
        academicYearId: 'year-1',
      }),
    ).rejects.toBeInstanceOf(AppBadRequestException);
  });

  it('blocks publish when report card is locked', async () => {
    jest.spyOn(service, 'preview').mockResolvedValue({
      summary: { isComplete: true, averageScore: 80 },
      enrollment: { sectionId: 'section-1' },
    } as never);
    publishedReportCardsRepo.findOne.mockResolvedValue({
      reportStatus: ReportCardStatus.LOCKED,
    });

    await expect(
      service.publish(adminUser, {
        studentId: 'student-1',
        academicYearId: 'year-1',
      }),
    ).rejects.toBeInstanceOf(AppBadRequestException);
  });
});
