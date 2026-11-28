import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  REQUIRED_ANY_PERMISSIONS_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from '../permissions.decorator';
import { AppErrorCodes } from '../../../common/errors/app-error-codes';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredAny = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_ANY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (
      (!required || required.length === 0) &&
      (!requiredAny || requiredAny.length === 0)
    ) {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ user?: unknown }>();
    const user = req.user as { permissions?: string[] } | undefined;
    const userPerms = new Set(user?.permissions ?? []);

    for (const perm of required ?? []) {
      if (!userPerms.has(perm)) {
        throw new ForbiddenException({
          message: 'Missing permission: ' + perm,
          code: AppErrorCodes.MISSING_PERMISSION,
          details: { permission: perm },
        });
      }
    }
    if (
      requiredAny?.length &&
      !requiredAny.some((perm) => userPerms.has(perm))
    ) {
      throw new ForbiddenException({
        message: 'Missing one of permissions: ' + requiredAny.join(', '),
        code: AppErrorCodes.MISSING_ANY_PERMISSION,
        details: { permissions: requiredAny },
      });
    }
    return true;
  }
}
