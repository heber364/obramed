import { afterAll } from 'vitest';
import { criarBanco } from '@/infra/postgres/client';
import { criarDadosPostgres } from '@/infra/postgres/data-postgres';
import { testarContratoDeDados } from '../contract/data.contract';
import { mudarAssinatura } from './test-plan';

// Mesmo contrato do adaptador em memória, agora contra o Postgres de verdade,
// com o login da aplicação (sujeito ao RLS).
const db = criarBanco(process.env.DATABASE_URL!);
afterAll(() => db.destroy());

testarContratoDeDados(
  'Postgres',
  () => criarDadosPostgres(db),
  (_d, companyId, a) =>
    mudarAssinatura(companyId, {
      plano: a.plan,
      situacao: a.status,
      teste_ate: a.trialEndsAt?.toISOString() ?? null,
      pago_ate: a.paidUntil?.toISOString() ?? null,
    }),
);
