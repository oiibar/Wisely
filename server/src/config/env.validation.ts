import * as Joi from 'joi';

const duration = () => Joi.string().pattern(/^\d+\s*(ms|s|m|h|d|w|y)?$/i);

/**
 * Schema for process.env. The application refuses to boot when any required
 * variable is missing or malformed, so misconfiguration surfaces at startup
 * instead of as a 500 deep inside a request.
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(4200),
  APP_URL: Joi.string().uri().default('http://localhost:3200'),
  CORS_ORIGINS: Joi.string().default('http://localhost:3200'),
  TRUST_PROXY: Joi.boolean().truthy('true').falsy('false').default(false),

  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgres', 'postgresql'] })
    .required(),
  DATABASE_SSL: Joi.boolean().truthy('true').falsy('false').default(false),
  DATABASE_CA_CERT: Joi.string().allow('').optional(),
  DATABASE_POOL_MAX: Joi.number().integer().min(1).max(100).default(10),

  JWT_SECRET: Joi.string().min(32).required(),
  ACCESS_TOKEN_TTL: duration().default('15m'),
  REFRESH_TOKEN_TTL: duration().default('30d'),
  EMAIL_VERIFICATION_TTL: duration().default('24h'),
  PASSWORD_RESET_TTL: duration().default('1h'),
  COOKIE_SECURE: Joi.boolean().truthy('true').falsy('false').default(false),

  THROTTLE_TTL_SECONDS: Joi.number().integer().min(1).default(60),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(120),
  AUTH_THROTTLE_LIMIT: Joi.number().integer().min(1).default(10),

  MAIL_TRANSPORT: Joi.string().valid('log', 'smtp').default('log'),
  MAIL_FROM: Joi.string().default('Wisely <no-reply@wisely.local>'),
  SMTP_HOST: Joi.string().when('MAIL_TRANSPORT', {
    is: 'smtp',
    then: Joi.required(),
    otherwise: Joi.optional(),
  }),
  SMTP_PORT: Joi.number().port().default(587),
  SMTP_SECURE: Joi.boolean().truthy('true').falsy('false').default(false),
  SMTP_USER: Joi.string().allow('').optional(),
  SMTP_PASSWORD: Joi.string().allow('').optional(),

  LOG_LEVEL: Joi.string().valid('fatal', 'error', 'warn', 'info', 'debug', 'trace').default('info'),
  SWAGGER_ENABLED: Joi.boolean().truthy('true').falsy('false').default(true),
  METRICS_ENABLED: Joi.boolean().truthy('true').falsy('false').default(true),
  SENTRY_DSN: Joi.string().uri().allow('').optional(),
});
