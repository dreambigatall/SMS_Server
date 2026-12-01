import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';

export function parseCorsOrigins(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * Builds the CORS policy.
 * - With CORS_ORIGINS set: only those origins are allowed.
 * - Without it outside production: any origin is reflected (local dev).
 * - Production without CORS_ORIGINS is rejected by env validation.
 */
export function buildCorsOptions(
  rawOrigins: string | undefined,
  isProduction: boolean,
): CorsOptions {
  const origins = parseCorsOrigins(rawOrigins);
  const base: CorsOptions = {
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Platform-Admin-Key',
      // Added by Safe Exam Browser / our SEB JavaScript fallback.
      'X-SafeExamBrowser-ConfigKeyHash',
      'X-SafeExamBrowser-RequestHash',
      'X-SEB-Page-Url',
      'X-SEB-JS-Config-Key-Hash',
      'X-SEB-JS-Browser-Exam-Key-Hash',
      'X-SEB-Attempt-Token',
    ],
    maxAge: 600,
  };

  if (!origins.length) {
    return { ...base, origin: !isProduction };
  }

  const allowed = new Set(origins);
  return {
    ...base,
    origin: (origin, callback) => {
      // Requests without an Origin header (curl, server-to-server, SEB config
      // downloads) are not subject to CORS.
      if (!origin || allowed.has(origin)) return callback(null, true);
      return callback(null, false);
    },
  };
}
