import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { ObramedDatabase } from './types';

// One pool per process. In development Next reloads modules, so we keep the pool
// on globalThis to avoid opening new connections on every edit.
const globalWithDb = globalThis as unknown as { __obramedDb?: Kysely<ObramedDatabase> };

// On Vercel each function instance has its own pool. With the Neon pooler
// (PgBouncer in transaction mode) a few connections per instance are enough, and
// idle connections are closed quickly so they do not hold pooler slots.
const MAX_CONNECTIONS = Number(process.env.DB_POOL_MAX ?? 10);

export function createDb(databaseUrl: string): Kysely<ObramedDatabase> {
  return new Kysely<ObramedDatabase>({
    dialect: new PostgresDialect({
      pool: new Pool({
        connectionString: databaseUrl,
        max: Number.isInteger(MAX_CONNECTIONS) && MAX_CONNECTIONS > 0 ? MAX_CONNECTIONS : 10,
        idleTimeoutMillis: 10_000,
        connectionTimeoutMillis: 10_000,
      }),
    }),
  });
}

export function database(): Kysely<ObramedDatabase> {
  if (!globalWithDb.__obramedDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL não definida');
    globalWithDb.__obramedDb = createDb(url);
  }
  return globalWithDb.__obramedDb;
}
