import { describe, expect, it } from 'vitest';
import { gerarTokenDeSessao, hashDoToken } from '@/auth/token';

describe('token de sessão', () => {
  it('tem 256 bits e não se repete', () => {
    const a = gerarTokenDeSessao();
    const b = gerarTokenDeSessao();
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(a).not.toBe(b);
  });

  it('o banco guarda o hash, nunca o token', () => {
    const token = gerarTokenDeSessao();
    const hash = hashDoToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashDoToken(token)).toBe(hash);
  });
});
