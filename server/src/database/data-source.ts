import 'reflect-metadata';
import { config as loadDotenv } from 'dotenv';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from './typeorm.config';

loadDotenv();

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required to run TypeORM CLI commands');
}

/** Used by the TypeORM CLI (migrations) and the seed script only. */
export const AppDataSource = new DataSource(
  buildDataSourceOptions({
    url: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === 'true',
    caCert: process.env.DATABASE_CA_CERT || undefined,
    logging: process.env.TYPEORM_LOGGING === 'true',
  }),
);
