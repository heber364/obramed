import { afterAll } from 'vitest';
import { createDb } from '@/infra/postgres/client';
import { createPostgresData } from '@/infra/postgres/data-postgres';
import { testDataContract } from '../contract/data.contract';
import { testEmailCodesContract } from '../contract/email-codes.contract';
import { testPasswordResetContract } from '../contract/password-reset.contract';
import { changeSubscription } from './test-plan';

// Same contract as the in-memory adapter, now against real Postgres,
// with the application login (subject to RLS).
const db = createDb(process.env.DATABASE_URL!);
afterAll(() => db.destroy());

testDataContract(
  'Postgres',
  () => createPostgresData(db),
  (_d, companyId, a) =>
    changeSubscription(companyId, {
      plan: a.plan,
      status: a.status,
      trial_ends_at: a.trialEndsAt?.toISOString() ?? null,
      paid_until: a.paidUntil?.toISOString() ?? null,
    }),
);

testEmailCodesContract('Postgres', () => createPostgresData(db));
testPasswordResetContract('Postgres', () => createPostgresData(db));
