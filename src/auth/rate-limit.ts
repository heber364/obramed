import type { TentativasLoginRepositorio } from '@/domain/repositories';

// Login attempt limit: slows down anyone trying to guess passwords.
// Stored in the database so it holds even with several app instances.
// Takes the repository as a parameter, so tests can use the in-memory adapter.
const WINDOW_MS = 15 * 60 * 1000;
export const MAX_PER_EMAIL = 5;
export const MAX_PER_IP = 30;

const keys = (email: string, ip: string) => ({ email: `email:${email}`, ip: `ip:${ip}` });

export async function canTryLogin(
  repo: TentativasLoginRepositorio,
  email: string,
  ip: string,
): Promise<boolean> {
  const k = keys(email, ip);
  const counts = await repo.contarDesde([k.email, k.ip], new Date(Date.now() - WINDOW_MS));
  return (counts[k.email] ?? 0) < MAX_PER_EMAIL && (counts[k.ip] ?? 0) < MAX_PER_IP;
}

export async function recordLoginFailure(
  repo: TentativasLoginRepositorio,
  email: string,
  ip: string,
): Promise<void> {
  const k = keys(email, ip);
  await repo.registrar([k.email, k.ip]);
}

export async function clearLoginFailures(repo: TentativasLoginRepositorio, email: string): Promise<void> {
  await repo.limpar(keys(email, '').email);
}
