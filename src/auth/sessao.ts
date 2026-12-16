import 'server-only';
import { cookies } from 'next/headers';
import { banco } from '@/db/cliente';
import { gerarTokenDeSessao, hashDoToken } from './token';

export const COOKIE_SESSAO = 'obramed_sessao';
// Duração fixa de 30 dias. Renovar a sessão exige gravar o cookie de novo, o que
// só pode ser feito em Server Actions ou Route Handlers; fica para uma issue.
const DURACAO_MS = 30 * 24 * 60 * 60 * 1000;

export interface Sessao {
  usuarioId: string;
  empresaId: string;
  expiraEm: Date;
}

export async function criarSessao(usuarioId: string, empresaId: string): Promise<void> {
  const token = gerarTokenDeSessao();
  const expiraEm = new Date(Date.now() + DURACAO_MS);
  await banco()
    .insertInto('sessoes')
    .values({
      id_hash: hashDoToken(token),
      usuario_id: usuarioId,
      empresa_id: empresaId,
      expira_em: expiraEm,
    })
    .execute();
  await gravarCookie(token, expiraEm);
}

export async function sessaoAtual(): Promise<Sessao | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (!token) return null;

  const idHash = hashDoToken(token);
  const linha = await banco()
    .selectFrom('sessoes')
    .select(['usuario_id', 'empresa_id', 'expira_em'])
    .where('id_hash', '=', idHash)
    .executeTakeFirst();
  if (!linha) return null;

  const expiraEm = new Date(linha.expira_em);
  if (expiraEm.getTime() <= Date.now()) {
    await banco().deleteFrom('sessoes').where('id_hash', '=', idHash).execute();
    return null;
  }

  return { usuarioId: linha.usuario_id, empresaId: linha.empresa_id, expiraEm };
}

export async function encerrarSessao(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE_SESSAO)?.value;
  if (token) {
    await banco().deleteFrom('sessoes').where('id_hash', '=', hashDoToken(token)).execute();
  }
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
