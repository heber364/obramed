import { describe, expect, it } from 'vitest';
import { verificarLoginDaApp } from '../../scripts/verificar-login-da-app';

describe('verificação do login da aplicação', () => {
  it('aceita o login da app', async () => {
    expect(await verificarLoginDaApp(process.env.DATABASE_URL!)).toEqual([]);
  });

  it('recusa o login de migração, que é dono das tabelas e ignora o RLS', async () => {
    const problemas = await verificarLoginDaApp(process.env.MIGRATION_DATABASE_URL!);
    expect(problemas.length).toBeGreaterThan(0);
  });
});
