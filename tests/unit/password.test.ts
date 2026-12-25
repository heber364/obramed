import { describe, expect, it } from 'vitest';
import { verifyPassword, hashPassword } from '@/auth/password';

describe('senha', () => {
  it('usa argon2id e confere a senha certa', async () => {
    const hash = await hashPassword('uma senha bem comprida');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'uma senha bem comprida')).toBe(true);
  });

  it('recusa senha errada e hash inválido sem lançar erro', async () => {
    const hash = await hashPassword('uma senha bem comprida');
    expect(await verifyPassword(hash, 'outra senha')).toBe(false);
    expect(await verifyPassword('lixo', 'qualquer')).toBe(false);
  });
});
