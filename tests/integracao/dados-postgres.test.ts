import { afterAll } from 'vitest';
import { criarBanco } from '@/infra/postgres/cliente';
import { criarDadosPostgres } from '@/infra/postgres/dados-postgres';
import { testarContratoDeDados } from '../contrato/dados.contrato';

// Mesmo contrato do adaptador em memória, agora contra o Postgres de verdade,
// com o login da aplicação (sujeito ao RLS).
const db = criarBanco(process.env.DATABASE_URL!);
afterAll(() => db.destroy());

testarContratoDeDados('Postgres', () => criarDadosPostgres(db));
