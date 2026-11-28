import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { AppErrorCode } from './app-error-codes';

type CodedErrorBody = {
  message: string;
  code: AppErrorCode;
  details?: unknown;
};

export class AppBadRequestException extends BadRequestException {
  constructor(message: string, code: AppErrorCode, details?: unknown) {
    super({ message, code, details } satisfies CodedErrorBody);
  }
}

export class AppForbiddenException extends ForbiddenException {
  constructor(message: string, code: AppErrorCode, details?: unknown) {
    super({ message, code, details } satisfies CodedErrorBody);
  }
}

export class AppUnauthorizedException extends UnauthorizedException {
  constructor(message: string, code: AppErrorCode, details?: unknown) {
    super({ message, code, details } satisfies CodedErrorBody);
  }
}

export class AppConflictException extends ConflictException {
  constructor(message: string, code: AppErrorCode, details?: unknown) {
    super({ message, code, details } satisfies CodedErrorBody);
  }
}

export class AppNotFoundException extends NotFoundException {
  constructor(message: string, code: AppErrorCode, details?: unknown) {
    super({ message, code, details } satisfies CodedErrorBody);
  }
}
