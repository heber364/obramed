import { describe, expect, it } from 'vitest';
import { verifyPassword, hashPassword } from '@/auth/password';

describe('password', () => {
  it('uses argon2id and checks the right password', async () => {
    const hash = await hashPassword('uma senha bem comprida');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'uma senha bem comprida')).toBe(true);
  });

  it('refuses a wrong password and an invalid hash without throwing an error', async () => {
    const hash = await hashPassword('uma senha bem comprida');
    expect(await verifyPassword(hash, 'outra senha')).toBe(false);
    expect(await verifyPassword('lixo', 'qualquer')).toBe(false);
  });
});
