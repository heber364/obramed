import 'server-only';
import { cookies } from 'next/headers';
import type { Sessao } from '@/dominio/entidades';
import { dados } from '@/infra/dados';
import { gerarTokenDeSessao, hashDoToken } from './token';

export type { Sessao };

export const COOKIE_SESSAO = 'obramed_sessao';
// Duração fixa de 30 dias. Renovar a sessão exige gravar o cookie de novo, o que
// só pode ser feito em Server Actions ou Route Handlers; fica para uma issue.
const DURACAO_MS = 30 * 24 * 60 * 60 * 1000;

export async function criarSessao(usuarioId: string, empresaId: string): Promise<void> {
  const token = gerarTokenDeSessao();
  const expiraEm = new Date(Date.now() + DURACAO_MS);
  await dados().sessoes.criar({ idHash: hashDoToken(token), usuarioId, empresaId, expiraEm });
  await gravarCookie(token, expiraEm);
}

export async function sessaoAtual(): Promise<Sessao | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (!token) return null;

  const idHash = hashDoToken(token);
  const sessao = await dados().sessoes.buscar(idHash);
  if (!sessao) return null;

  if (sessao.expiraEm.getTime() <= Date.now()) {
    await dados().sessoes.remover(idHash);
    return null;
  }
  return sessao;
}

export async function encerrarSessao(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) await dados().sessoes.remover(hashDoToken(token));
  jar.delete(COOKIE_SESSAO);
}

async function gravarCookie(token: string, expiraEm: Date): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_SESSAO, token, {
    httpOnly: true, // JavaScript da página não lê o cookie (protege contra XSS)
    secure: process.env.NODE_ENV === 'production', // só via HTTPS em produção
    sameSite: 'lax', // não vai em requisições de outros sites (CSRF)
    path: '/',
    expires: expiraEm,
  });
}
