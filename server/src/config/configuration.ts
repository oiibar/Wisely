export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  env: NodeEnv;
  port: number;
  appUrl: string;
  corsOrigins: string[];
  trustProxy: boolean;
  logLevel: string;
  swaggerEnabled: boolean;
  metricsEnabled: boolean;
  sentryDsn: string | undefined;
  database: {
    url: string;
    ssl: boolean;
    caCert?: string;
    poolMax: number;
  };
  auth: {
    jwtSecret: string;
    accessTokenTtl: string;
    refreshTokenTtl: string;
    emailVerificationTtl: string;
    passwordResetTtl: string;
    cookieSecure: boolean;
  };
  throttle: {
    ttlSeconds: number;
    limit: number;
    authLimit: number;
  };
  mail: {
    transport: 'log' | 'smtp';
    from: string;
    smtp: {
      host: string | undefined;
      port: number;
      secure: boolean;
      user: string | undefined;
      password: string | undefined;
    };
  };
}

const bool = (value: string | undefined, fallback = false) =>
  value === undefined || value === '' ? fallback : value === 'true';

const list = (value: string | undefined, fallback: string) =>
  (value ?? fallback)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

const optional = (value: string | undefined) =>
  value === undefined || value === '' ? undefined : value;

/** Typed view over the (already validated) environment. */
export default (): AppConfig => ({
  env: (process.env.NODE_ENV as NodeEnv) ?? 'development',
  port: Number(process.env.PORT ?? 4200),
  appUrl: process.env.APP_URL ?? 'http://localhost:3200',
  corsOrigins: list(process.env.CORS_ORIGINS, 'http://localhost:3200'),
  trustProxy: bool(process.env.TRUST_PROXY),
  logLevel: process.env.LOG_LEVEL ?? 'info',
  swaggerEnabled: bool(process.env.SWAGGER_ENABLED, true),
  metricsEnabled: bool(process.env.METRICS_ENABLED, true),
  sentryDsn: optional(process.env.SENTRY_DSN),
  database: {
    url: process.env.DATABASE_URL as string,
    ssl: bool(process.env.DATABASE_SSL),
    caCert: process.env.DATABASE_CA_CERT || undefined,
    poolMax: Number(process.env.DATABASE_POOL_MAX ?? 10),
  },
  auth: {
    jwtSecret: process.env.JWT_SECRET as string,
    accessTokenTtl: process.env.ACCESS_TOKEN_TTL ?? '15m',
    refreshTokenTtl: process.env.REFRESH_TOKEN_TTL ?? '30d',
    emailVerificationTtl: process.env.EMAIL_VERIFICATION_TTL ?? '24h',
    passwordResetTtl: process.env.PASSWORD_RESET_TTL ?? '1h',
    cookieSecure: bool(process.env.COOKIE_SECURE) || process.env.NODE_ENV === 'production',
  },
  throttle: {
    ttlSeconds: Number(process.env.THROTTLE_TTL_SECONDS ?? 60),
    limit: Number(process.env.THROTTLE_LIMIT ?? 120),
    authLimit: Number(process.env.AUTH_THROTTLE_LIMIT ?? 10),
  },
  mail: {
    transport: (process.env.MAIL_TRANSPORT as 'log' | 'smtp') ?? 'log',
    from: process.env.MAIL_FROM ?? 'Wisely <no-reply@wisely.local>',
    smtp: {
      host: optional(process.env.SMTP_HOST),
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: bool(process.env.SMTP_SECURE),
      user: optional(process.env.SMTP_USER),
      password: optional(process.env.SMTP_PASSWORD),
    },
  },
});
