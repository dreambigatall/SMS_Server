import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { ApiErrorResponse } from './api-response.types';

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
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
