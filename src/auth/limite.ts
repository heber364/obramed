import type { TentativasLoginRepositorio } from '@/dominio/repositorios';

// Limite de tentativas de login: freia quem tenta adivinhar senhas.
// Guardado no banco para valer mesmo com várias instâncias do app.
// Recebe o repositório como parâmetro: assim o teste usa o adaptador em memória.
const JANELA_MS = 15 * 60 * 1000;
export const MAX_POR_EMAIL = 5;
export const MAX_POR_IP = 30;

const chaves = (email: string, ip: string) => ({ email: `email:${email}`, ip: `ip:${ip}` });

export async function podeTentarLogin(
  repo: TentativasLoginRepositorio,
  email: string,
  ip: string,
): Promise<boolean> {
  const c = chaves(email, ip);
  const contagem = await repo.contarDesde([c.email, c.ip], new Date(Date.now() - JANELA_MS));
  return (contagem[c.email] ?? 0) < MAX_POR_EMAIL && (contagem[c.ip] ?? 0) < MAX_POR_IP;
}

export async function registrarFalhaDeLogin(
  repo: TentativasLoginRepositorio,
  email: string,
  ip: string,
): Promise<void> {
  const c = chaves(email, ip);
  await repo.registrar([c.email, c.ip]);
}

export async function limparFalhasDeLogin(repo: TentativasLoginRepositorio, email: string): Promise<void> {
  await repo.limpar(chaves(email, '').email);
}
