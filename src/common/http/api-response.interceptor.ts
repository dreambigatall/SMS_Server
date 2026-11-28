import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, map } from 'rxjs';
import { ApiPaginatedPayload, ApiSuccessResponse } from './api-response.types';
import { SUCCESS_MESSAGE_KEY } from './success-message.decorator';

@Injectable()
export class ApiResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const message =
      this.reflector.getAllAndOverride<string>(SUCCESS_MESSAGE_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'Request completed successfully';

    return next.handle().pipe(map((payload) => this.wrap(payload, message)));
  }

  private wrap(payload: unknown, message: string): ApiSuccessResponse {
    if (this.isAlreadyWrapped(payload)) {
      return payload;
    }

    if (this.isPaginatedPayload(payload)) {
      return {
        success: true,
        message,
        data: payload.data,
        meta: payload.meta,
      };
    }

    return {
      success: true,
      message,
      data: payload ?? null,
      meta: null,
    };
  }

  private isAlreadyWrapped(payload: unknown): payload is ApiSuccessResponse {
    return (
      !!payload &&
      typeof payload === 'object' &&
      'success' in payload &&
      'data' in payload &&
      'meta' in payload
    );
  }

  private isPaginatedPayload(payload: unknown): payload is ApiPaginatedPayload {
    return (
      !!payload &&
      typeof payload === 'object' &&
      'data' in payload &&
      'meta' in payload &&
      !('success' in payload)
    );
  }
}
