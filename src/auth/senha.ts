import { hash, verify } from '@node-rs/argon2';

// Argon2id com os parâmetros mínimos recomendados pela OWASP
// (19 MiB de memória, 2 iterações, 1 thread). Ele é lento de propósito:
// cada tentativa de adivinhar uma senha vazada custa caro para quem ataca.
const OPCOES = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export function gerarHashDeSenha(senha: string): Promise<string> {
  return hash(senha, OPCOES);
}

export async function conferirSenha(hashGuardado: string, senha: string): Promise<boolean> {
  try {
    return await verify(hashGuardado, senha);
  } catch {
    return false;
  }
}

// Hash de uma senha qualquer, usado quando o e-mail não existe. Conferir
// contra ele gasta o mesmo tempo que um login real, e assim o tempo de
// resposta não revela quais e-mails têm conta.
let hashFicticio: Promise<string> | undefined;
export function hashParaEmailInexistente(): Promise<string> {
  hashFicticio ??= gerarHashDeSenha('senha-ficticia-para-tempo-constante');
  return hashFicticio;
}
