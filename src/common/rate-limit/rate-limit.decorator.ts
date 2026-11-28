import { SetMetadata } from '@nestjs/common';

export type RateLimitOptions = {
  name: string;
  max: number;
  windowMs: number;
};

export const RATE_LIMIT_METADATA_KEY = 'rate_limit_options';

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_METADATA_KEY, options);
