import 'reflect-metadata';
import './setup-env';
import { DataSource } from 'typeorm';
import { buildDataSourceOptions } from '../src/database/typeorm.config';

/**
 * Rebuilds the test schema from migrations before the suite runs. This also
 * exercises the migrations themselves (up from empty, then down and up again).
 */
export default async function globalSetup() {
  const ds = new DataSource(
    buildDataSourceOptions({ url: process.env.DATABASE_URL as string, ssl: false }),
  );
  await ds.initialize();
  await ds.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await ds.runMigrations();
  await ds.undoLastMigration();
  await ds.runMigrations();
  await ds.destroy();
}
