import { ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PlatformAdminGuard } from './platform-admin.guard';

describe('PlatformAdminGuard', () => {
  const config = {
    getOrThrow: jest.fn().mockReturnValue('expected-admin-key'),
  } as unknown as ConfigService;

  const getContext = (header?: string | string[]) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          headers:
            header === undefined ? {} : { 'x-platform-admin-key': header },
        }),
      }),
    }) as any;

  it('allows requests with the expected platform admin key', () => {
    const guard = new PlatformAdminGuard(config);

    expect(guard.canActivate(getContext('expected-admin-key'))).toBe(true);
  });

  it('allows requests when the key is provided as the first array value', () => {
    const guard = new PlatformAdminGuard(config);

    expect(
      guard.canActivate(getContext(['expected-admin-key', 'ignored'])),
    ).toBe(true);
  });

  it('rejects requests when the platform admin key is missing', () => {
    const guard = new PlatformAdminGuard(config);

    expect(() => guard.canActivate(getContext())).toThrow(
      new ForbiddenException('Platform admin key required'),
    );
  });

  it('rejects requests when the platform admin key is invalid', () => {
    const guard = new PlatformAdminGuard(config);

    expect(() => guard.canActivate(getContext('wrong-key'))).toThrow(
      new ForbiddenException('Platform admin key required'),
    );
  });
});
