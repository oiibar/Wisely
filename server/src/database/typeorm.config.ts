import { join } from 'path';
import { DataSourceOptions } from 'typeorm';

export interface DatabaseConnectionOptions {
  url: string;
  ssl: boolean;
  poolMax?: number;
  /** PEM CA bundle for providers with a private CA (optional). */
  caCert?: string;
  /** Log SQL statements. Local debugging only. */
  logging?: boolean;
}

/**
 * Single source of truth for TypeORM options, shared by the Nest module, the
 * migration CLI and the seed script so they can never drift apart.
 *
 * `synchronize` is never enabled: every schema change is a versioned
 * migration in ./migrations.
 */
export function buildDataSourceOptions(opts: DatabaseConnectionOptions): DataSourceOptions {
  return {
    type: 'postgres',
    url: opts.url,
    ssl: opts.ssl
      ? { rejectUnauthorized: true, ...(opts.caCert ? { ca: opts.caCert } : {}) }
      : false,
    entities: [join(__dirname, '..', '**', '*.entity.{ts,js}')],
    migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
    migrationsTableName: 'migrations',
    synchronize: false,
    logging: opts.logging ?? false,
    extra: {
      max: opts.poolMax ?? 10,
      // Fail fast instead of hanging a request when the pool is exhausted.
      connectionTimeoutMillis: 5_000,
      idleTimeoutMillis: 30_000,
      statement_timeout: 10_000,
    },
  };
}
