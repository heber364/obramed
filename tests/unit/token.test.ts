import { describe, expect, it } from 'vitest';
import { generateSessionToken, hashToken } from '@/auth/token';

describe('token de sessão', () => {
  it('tem 256 bits e não se repete', () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(a).not.toBe(b);
  });

  it('o banco guarda o hash, nunca o token', () => {
    const token = generateSessionToken();
    const hash = hashToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashToken(token)).toBe(hash);
  });
});
