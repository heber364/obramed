import 'server-only';
import { cookies } from 'next/headers';
import type { Sessao } from '@/domain/entities';
import { dados } from '@/infra/data';
import { generateSessionToken, hashToken } from './token';

export type { Sessao };

export const SESSION_COOKIE = 'obramed_sessao';
// Fixed duration of 30 days. Renewing the session requires writing the cookie again, which
// can only be done in Server Actions or Route Handlers; left for a future issue.
const DURATION_MS = 30 * 24 * 60 * 60 * 1000;

export async function createSession(userId: string, companyId: string): Promise<void> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + DURATION_MS);
  await dados().sessoes.criar({
    idHash: hashToken(token),
    usuarioId: userId,
    empresaId: companyId,
    expiraEm: expiresAt,
  });
  await writeCookie(token, expiresAt);
}

export async function currentSession(): Promise<Sessao | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const idHash = hashToken(token);
  const session = await dados().sessoes.buscar(idHash);
  if (!session) return null;

  if (session.expiraEm.getTime() <= Date.now()) {
    await dados().sessoes.remover(idHash);
    return null;
  }
  return session;
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await dados().sessoes.remover(hashToken(token));
  jar.delete(SESSION_COOKIE);
}

async function writeCookie(token: string, expiresAt: Date): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true, // page JavaScript cannot read the cookie (XSS protection)
    secure: process.env.NODE_ENV === 'production', // HTTPS only in production
    sameSite: 'lax', // not sent on requests from other sites (CSRF)
    path: '/',
    expires: expiresAt,
  });
}
