import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export type CurrentUser = {
  userId: string;
  schoolId: string;
  permissions: string[];
  tokenVersion?: number;
};

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): CurrentUser => {
    const req = ctx.switchToHttp().getRequest<{ user?: unknown }>();
    return req.user as CurrentUser;
  },
);
