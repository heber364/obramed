import 'server-only';
import type { Dados } from '@/dominio/repositorios';
import { banco } from './postgres/cliente';
import { criarDadosPostgres } from './postgres/dados-postgres';

/**
 * Ponto único onde o app escolhe o adaptador de dados ("composition root").
 * Trocar de banco no futuro é trocar esta linha por outro adaptador que passe
 * nos testes de contrato. Trocar Neon por um Postgres numa VPS nem passa por
 * aqui: é só mudar a DATABASE_URL.
 */
let instancia: Dados | undefined;

export function dados(): Dados {
  instancia ??= criarDadosPostgres(banco());
  return instancia;
}
