import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(3000),

  DB_HOST: Joi.string().hostname().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_DATABASE: Joi.string().required(),

  JWT_SECRET: Joi.string().min(16).required(),
  PLATFORM_ADMIN_KEY: Joi.string().min(16).required(),

  // Short-lived access tokens; clients renew them with a refresh token.
  JWT_ACCESS_TOKEN_TTL_SECONDS: Joi.number()
    .integer()
    .min(60)
    .max(24 * 60 * 60)
    .default(15 * 60),
  REFRESH_TOKEN_TTL_DAYS: Joi.number().integer().min(1).max(90).default(30),

  // Comma-separated list of allowed browser origins, e.g.
  // "https://app.school.com,https://admin.school.com". Required in production.
  CORS_ORIGINS: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.required(),
    otherwise: Joi.optional().allow(''),
  }),

  // Number of reverse proxies in front of the API (0 = connect directly).
  // Express uses it to derive the real client IP from X-Forwarded-For.
  TRUST_PROXY_HOPS: Joi.number().integer().min(0).max(10).default(0),

  // Public origins as browsers see them, e.g. https://api.school.com and
  // https://app.school.com. Safe Exam Browser hashes are computed over the
  // exact URL, so set these when the API runs behind a proxy.
  PUBLIC_API_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .optional(),
  PUBLIC_APP_URL: Joi.string()
    .uri({ scheme: ['http', 'https'] })
    .optional(),
  // Lifetime of the signed link that hands a .seb config to SEB.
  SEB_LINK_TTL_SECONDS: Joi.number().integer().min(60).max(3600).default(600),

  TYPEORM_SYNCHRONIZE: Joi.boolean()
    .truthy('true')
    .falsy('false')
    .default(false),
  TYPEORM_LOGGING: Joi.boolean().truthy('true').falsy('false').default(false),
});
