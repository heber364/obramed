import { describe, expect, it } from 'vitest';
import { conferirSenha, gerarHashDeSenha } from '@/auth/password';

describe('senha', () => {
  it('usa argon2id e confere a senha certa', async () => {
    const hash = await gerarHashDeSenha('uma senha bem comprida');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await conferirSenha(hash, 'uma senha bem comprida')).toBe(true);
  });

  it('recusa senha errada e hash inválido sem lançar erro', async () => {
    const hash = await gerarHashDeSenha('uma senha bem comprida');
    expect(await conferirSenha(hash, 'outra senha')).toBe(false);
    expect(await conferirSenha('lixo', 'qualquer')).toBe(false);
  });
});
