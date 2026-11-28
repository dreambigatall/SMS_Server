import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, timingSafeEqual } from 'crypto';

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<unknown>();
    const headers =
      req && typeof req === 'object' && 'headers' in req
        ? (req as { headers?: unknown }).headers
        : undefined;
    const header =
      headers && typeof headers === 'object'
        ? (headers as Record<string, unknown>)['x-platform-admin-key']
        : undefined;
    let key: string | undefined;
    if (typeof header === 'string') {
      key = header;
    } else if (Array.isArray(header)) {
      const arr = header as unknown[];
      const first = arr[0];
      key = typeof first === 'string' ? first : undefined;
    }

    const expected = this.config.getOrThrow<string>('PLATFORM_ADMIN_KEY');
    if (!key || !PlatformAdminGuard.safeEquals(key, expected)) {
      throw new ForbiddenException('Platform admin key required');
    }
    return true;
  }

  /** Constant-time comparison; hashing first equalises the buffer lengths. */
  private static safeEquals(provided: string, expected: string): boolean {
    const a = createHash('sha256').update(provided).digest();
    const b = createHash('sha256').update(expected).digest();
    return timingSafeEqual(a, b);
  }
}
