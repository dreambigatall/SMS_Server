import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRED_PERMISSIONS_KEY } from '../permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<{ user?: unknown }>();
    const user = req.user as { permissions?: string[] } | undefined;
    const userPerms = new Set(user?.permissions ?? []);

    for (const perm of required) {
      if (!userPerms.has(perm)) {
        throw new ForbiddenException('Missing permission: ' + perm);
      }
    }
    return true;
  }
}
