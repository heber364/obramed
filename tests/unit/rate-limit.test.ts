import { describe, expect, it } from 'vitest';
import {
  MAX_POR_EMAIL,
  podeTentarLogin,
  registrarFalhaDeLogin,
  limparFalhasDeLogin,
} from '@/auth/rate-limit';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

describe('limite de tentativas de login', () => {
  it('bloqueia o e-mail depois do máximo de falhas e libera ao limpar', async () => {
    const { tentativasLogin } = criarDadosEmMemoria();
    for (let i = 0; i < MAX_POR_EMAIL; i++) {
      expect(await podeTentarLogin(tentativasLogin, 'a@b.com', '1.1.1.1')).toBe(true);
      await registrarFalhaDeLogin(tentativasLogin, 'a@b.com', '1.1.1.1');
    }
    expect(await podeTentarLogin(tentativasLogin, 'a@b.com', '1.1.1.1')).toBe(false);
    expect(await podeTentarLogin(tentativasLogin, 'outro@b.com', '2.2.2.2')).toBe(true);
    await limparFalhasDeLogin(tentativasLogin, 'a@b.com');
    expect(await podeTentarLogin(tentativasLogin, 'a@b.com', '1.1.1.1')).toBe(true);
  });
});
