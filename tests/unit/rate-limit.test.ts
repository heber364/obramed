import { describe, expect, it } from 'vitest';
import { MAX_PER_EMAIL, canTryLogin, recordLoginFailure, clearLoginFailures } from '@/auth/rate-limit';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

describe('limite de tentativas de login', () => {
  it('bloqueia o e-mail depois do máximo de falhas e libera ao limpar', async () => {
    const { loginAttempts: tentativasLogin } = criarDadosEmMemoria();
    for (let i = 0; i < MAX_PER_EMAIL; i++) {
      expect(await canTryLogin(tentativasLogin, 'a@b.com', '1.1.1.1')).toBe(true);
      await recordLoginFailure(tentativasLogin, 'a@b.com', '1.1.1.1');
    }
    expect(await canTryLogin(tentativasLogin, 'a@b.com', '1.1.1.1')).toBe(false);
    expect(await canTryLogin(tentativasLogin, 'outro@b.com', '2.2.2.2')).toBe(true);
    await clearLoginFailures(tentativasLogin, 'a@b.com');
    expect(await canTryLogin(tentativasLogin, 'a@b.com', '1.1.1.1')).toBe(true);
  });
});
