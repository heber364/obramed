import 'server-only';
import type { Data } from '@/domain/repositories';
import { database } from './postgres/client';
import { createPostgresData } from './postgres/data-postgres';

/**
 * Single place where the app chooses the data adapter ("composition root").
 * Switching databases later means replacing this line with another adapter that
 * passes the contract tests. Moving from Neon to Postgres on a VPS does not even
 * touch this file: just change DATABASE_URL.
 */
let instance: Data | undefined;

export function data(): Data {
  instance ??= createPostgresData(database());
  return instance;
}
