import { buildCorsOptions, parseCorsOrigins } from './cors';

type OriginFn = (
  origin: string | undefined,
  cb: (err: Error | null, allow?: boolean) => void,
) => void;

const check = (fn: OriginFn, origin: string | undefined) =>
  new Promise<boolean | undefined>((resolve) =>
    fn(origin, (_err, allow) => resolve(allow)),
  );

describe('CORS options', () => {
  it('parses a comma-separated list and strips trailing slashes', () => {
    expect(parseCorsOrigins(' https://a.com/, https://b.com ,,')).toEqual([
      'https://a.com',
      'https://b.com',
    ]);
  });

  it('allows only listed origins when configured', async () => {
    const options = buildCorsOptions('https://app.school.com', true);
    const fn = options.origin as OriginFn;
    await expect(check(fn, 'https://app.school.com')).resolves.toBe(true);
    await expect(check(fn, 'https://evil.example')).resolves.toBe(false);
    await expect(check(fn, undefined)).resolves.toBe(true);
  });

  it('reflects any origin in development when nothing is configured', () => {
    expect(buildCorsOptions(undefined, false).origin).toBe(true);
    expect(buildCorsOptions('', true).origin).toBe(false);
  });
});
