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
  (_d, empresaId, a) =>
    mudarAssinatura(empresaId, {
      plano: a.plano,
      situacao: a.situacao,
      teste_ate: a.testeAte?.toISOString() ?? null,
      pago_ate: a.pagoAte?.toISOString() ?? null,
    }),
);
