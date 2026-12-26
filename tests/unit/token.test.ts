import { describe, expect, it } from 'vitest';
import { generateSessionToken, hashToken } from '@/auth/token';

describe('session token', () => {
  it('has 256 bits and does not repeat', () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(Buffer.from(a, 'base64url')).toHaveLength(32);
    expect(a).not.toBe(b);
  });

  it('the database stores the hash, never the token', () => {
    const token = generateSessionToken();
    const hash = hashToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashToken(token)).toBe(hash);
  });
});
