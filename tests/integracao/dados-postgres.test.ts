import { afterAll } from 'vitest';
import { criarBanco } from '@/infra/postgres/cliente';
import { criarDadosPostgres } from '@/infra/postgres/dados-postgres';
import { testarContratoDeDados } from '../contrato/dados.contrato';
import { mudarAssinatura } from './plano-de-teste';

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
