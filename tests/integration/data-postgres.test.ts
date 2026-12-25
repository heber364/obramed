import { afterAll } from 'vitest';
import { createDb } from '@/infra/postgres/client';
import { createPostgresData } from '@/infra/postgres/data-postgres';
import { testarContratoDeDados } from '../contract/data.contract';
import { mudarAssinatura } from './test-plan';

// Mesmo contrato do adaptador em memória, agora contra o Postgres de verdade,
// com o login da aplicação (sujeito ao RLS).
const db = createDb(process.env.DATABASE_URL!);
afterAll(() => db.destroy());

testarContratoDeDados(
  'Postgres',
  () => createPostgresData(db),
  (_d, companyId, a) =>
    mudarAssinatura(companyId, {
      plano: a.plan,
      situacao: a.status,
      teste_ate: a.trialEndsAt?.toISOString() ?? null,
      pago_ate: a.paidUntil?.toISOString() ?? null,
    }),
);
