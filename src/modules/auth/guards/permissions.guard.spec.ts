import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';

describe('PermissionsGuard', () => {
  const getContext = (permissions?: string[]) =>
    ({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({
          user: permissions ? { permissions } : undefined,
        }),
      }),
    }) as any;

  it('allows requests when no permissions are required', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(undefined),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(guard.canActivate(getContext(['view_students']))).toBe(true);
  });

  it('allows requests when the user has the required permission', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['view_students']),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(guard.canActivate(getContext(['view_students']))).toBe(true);
  });

  it('rejects requests when the user lacks a required permission', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(['edit_students']),
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);

    expect(() => guard.canActivate(getContext(['view_students']))).toThrow(
      new ForbiddenException('Missing permission: edit_students'),
    );
  });
});
