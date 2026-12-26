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
      plano: a.plan,
      situacao: a.status,
      teste_ate: a.trialEndsAt?.toISOString() ?? null,
      pago_ate: a.paidUntil?.toISOString() ?? null,
    }),
);

testEmailCodesContract('Postgres', () => createPostgresData(db));
testPasswordResetContract('Postgres', () => createPostgresData(db));
