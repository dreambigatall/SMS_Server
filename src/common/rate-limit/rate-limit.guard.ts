import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { AppErrorCodes } from '../errors/app-error-codes';
import {
  RATE_LIMIT_METADATA_KEY,
  RateLimitOptions,
} from './rate-limit.decorator';

type RateLimitBucket = {
  count: number;
  resetAt: number;
};

@Injectable()
export class RateLimitGuard implements CanActivate {
  private static readonly buckets = new Map<string, RateLimitBucket>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<RateLimitOptions>(
      RATE_LIMIT_METADATA_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const now = Date.now();
    const key = `${options.name}:${this.getClientIp(request)}`;
    const existing = RateLimitGuard.buckets.get(key);
    const bucket =
      existing && existing.resetAt > now
        ? existing
        : { count: 0, resetAt: now + options.windowMs };

    if (bucket.count >= options.max) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((bucket.resetAt - now) / 1000),
      );

      throw new HttpException(
        {
          code: AppErrorCodes.RATE_LIMITED,
          message: 'Too many requests. Please try again later.',
          details: {
            retryAfterSeconds,
            limit: options.max,
            windowMs: options.windowMs,
          },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    bucket.count += 1;
    RateLimitGuard.buckets.set(key, bucket);
    this.cleanupExpiredBuckets(now);

    return true;
  }

  private getClientIp(request: Request): string {
    const forwardedFor = request.headers['x-forwarded-for'];
    const firstForwardedIp = Array.isArray(forwardedFor)
      ? forwardedFor[0]
      : forwardedFor?.split(',')[0];

    return (
      firstForwardedIp?.trim() ||
      request.ip ||
      request.socket.remoteAddress ||
      'unknown'
    );
  }

  private cleanupExpiredBuckets(now: number) {
    if (RateLimitGuard.buckets.size < 1000) {
      return;
    }

    for (const [key, bucket] of RateLimitGuard.buckets.entries()) {
      if (bucket.resetAt <= now) {
        RateLimitGuard.buckets.delete(key);
      }
    }
  }
}
