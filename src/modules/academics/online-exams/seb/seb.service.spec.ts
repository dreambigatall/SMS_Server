import { ConfigService } from '@nestjs/config';
import { AppErrorCodes } from '../../../../common/errors/app-error-codes';
import { sebHash } from './seb-verification';
import { SebService } from './seb.service';

describe('SebService', () => {
  const env: Record<string, unknown> = {
    JWT_SECRET: 'test-secret-for-seb-links',
    SEB_LINK_TTL_SECONDS: 600,
    PUBLIC_APP_URL: 'https://app.school.test/',
    CORS_ORIGINS: 'https://app.school.test,https://admin.school.test',
  };
  const config = {
    get: (k: string) => env[k],
    getOrThrow: (k: string) => env[k],
  } as unknown as ConfigService;
  const service = new SebService(config);
  const key = 'd'.repeat(64);

  it('builds start and quit URLs from the app origin', () => {
    expect(service.sebUrlsFor('exam-1')).toMatchObject({
      startUrl: 'https://app.school.test/seb/start',
      examStartUrl: 'https://app.school.test/seb/start?exam=exam-1',
      quitUrl: 'https://app.school.test/seb/finished',
      appOrigins: ['https://app.school.test', 'https://admin.school.test'],
    });
  });

  it('binds the attempt pass to attempt, student and browser', () => {
    const attempt = { id: 'attempt-1', userId: 'user-1' };
    const ua = 'Mozilla/5.0 SEB/3.10.3';
    const token = service.createAttemptToken(attempt, ua);
    expect(service.verifyAttemptToken(token, attempt, ua)).toBe(true);
    expect(service.verifyAttemptToken(token, attempt, 'Chrome')).toBe(false);
    expect(
      service.verifyAttemptToken(token, { ...attempt, userId: 'user-2' }, ua),
    ).toBe(false);
    expect(
      service.verifyAttemptToken(token, { ...attempt, id: 'attempt-2' }, ua),
    ).toBe(false);
    expect(service.verifyAttemptToken(undefined, attempt, ua)).toBe(false);
    expect(service.verifyAttemptToken('', attempt, ua)).toBe(false);
  });

  it('round-trips a signed launch token', () => {
    const { token } = service.createLinkToken({
      examId: 'exam-1',
      schoolId: 'school-1',
      userId: 'user-1',
    });
    expect(service.verifyLinkToken(token)).toMatchObject({
      examId: 'exam-1',
      schoolId: 'school-1',
    });
  });

  it('rejects tampered and expired tokens', () => {
    const { token } = service.createLinkToken({
      examId: 'exam-1',
      schoolId: 'school-1',
      userId: 'user-1',
    });
    const [body, sig] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(body, 'base64url').toString()),
        examId: 'exam-2',
      }),
    ).toString('base64url');
    expect(() => service.verifyLinkToken(`${forged}.${sig}`)).toThrow();

    jest.useFakeTimers().setSystemTime(Date.now() + 601_000);
    try {
      expect(() => service.verifyLinkToken(token)).toThrow(
        expect.objectContaining({
          response: expect.objectContaining({
            code: AppErrorCodes.SEB_LINK_INVALID,
          }),
        }),
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('maps https to sebs and http to seb', () => {
    expect(service.toSebScheme('https://api.test/x.seb')).toBe(
      'sebs://api.test/x.seb',
    );
    expect(service.toSebScheme('http://localhost:3000/x.seb')).toBe(
      'seb://localhost:3000/x.seb',
    );
  });

  it('only enforces SEB when the exam requires it', () => {
    const exam = {
      id: 'exam-1',
      sebRequired: false,
      sebConfigKeys: [key],
      sebBrowserExamKeys: [],
    };
    expect(service.assertAllowed(exam, undefined)).toBeNull();

    const required = { ...exam, sebRequired: true };
    expect(() =>
      service.assertAllowed(required, { absoluteUrl: 'https://api/x' }),
    ).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: AppErrorCodes.SEB_REQUIRED }),
      }),
    );
    expect(
      service.assertAllowed(required, {
        absoluteUrl: 'https://api/x',
        configKeyHash: sebHash('https://api/x', key),
      }),
    ).toEqual({ ok: true, method: 'HEADER_CONFIG_KEY' });
  });
});
