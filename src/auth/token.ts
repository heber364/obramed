import { createHash, randomBytes } from 'node:crypto';

// 32 bytes aleatórios (256 bits): impossível de adivinhar.
export function gerarTokenDeSessao(): string {
  return randomBytes(32).toString('base64url');
}

// O banco guarda só o hash do token. Quem ler a tabela de sessões não
// consegue se passar por ninguém.
export function hashDoToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// Link do dono da obra (#15): mesmo tamanho do token de sessão. O banco
// guarda o sha256 em bytes (32), conferido por check na tabela.
export function gerarTokenDoLink(): string {
  return randomBytes(32).toString('base64url');
}

export function hashDoTokenDoLink(token: string): Buffer {
  return createHash('sha256').update(token).digest();
}

/** Formato do token do link: 32 bytes em base64url, sem preenchimento. */
export const FORMATO_DO_TOKEN_DO_LINK = /^[A-Za-z0-9_-]{43}$/;
