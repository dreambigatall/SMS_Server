import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { AppErrorCodes } from '../errors/app-error-codes';
import { ApiErrorResponse } from './api-response.types';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    // Unexpected errors (DB driver, bugs) can carry SQL text or internals.
    // Log them in full, but return only a generic body to the client.
    if (!(exception instanceof HttpException)) {
      const request = ctx.getRequest<Request>();
      this.logger.error(
        `Unhandled error on ${request?.method} ${request?.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
      const body: ApiErrorResponse = {
        success: false,
        message: 'Internal server error',
        error: {
          code: AppErrorCodes.INTERNAL_ERROR,
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          details: null,
        },
        data: null,
        meta: null,
      };
      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(body);
      return;
    }

    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException ? exception.getResponse() : null;

    const message = this.getMessage(exception, exceptionResponse);
    const details = this.getDetails(exceptionResponse);

    const body: ApiErrorResponse = {
      success: false,
      message,
      error: {
        code: this.getCode(statusCode, exceptionResponse),
        statusCode,
        details,
      },
      data: null,
      meta: null,
    };

    response.status(statusCode).json(body);
  }

  private getMessage(exception: unknown, exceptionResponse: unknown) {
    if (
      exceptionResponse &&
      typeof exceptionResponse === 'object' &&
      'message' in exceptionResponse
    ) {
      const value = (exceptionResponse as { message?: unknown }).message;
      if (Array.isArray(value)) return value.join(', ');
      if (typeof value === 'string') return value;
    }

    if (exception instanceof Error) return exception.message;

    return 'Internal server error';
  }

  private getDetails(exceptionResponse: unknown) {
    if (!exceptionResponse || typeof exceptionResponse !== 'object')
      return null;
    const response = exceptionResponse as Record<string, unknown>;
    if ('details' in response) return response.details ?? null;
    if (Array.isArray(response.message)) return response.message;
    return response.error ? { error: response.error } : null;
  }

  private getCode(statusCode: number, exceptionResponse: unknown) {
    if (
      exceptionResponse &&
      typeof exceptionResponse === 'object' &&
      'code' in exceptionResponse
    ) {
      const code = (exceptionResponse as { code?: unknown }).code;
      if (typeof code === 'string') return code;
    }
    const key = HttpStatus[statusCode] as string | undefined;
    return key ?? 'ERROR';
  }
}
