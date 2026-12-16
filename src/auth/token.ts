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
