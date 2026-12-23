import { describe, expect, it } from 'vitest';
import { cadastroSchema, emailSchema } from '@/auth/validation';

describe('validação', () => {
  it('normaliza o e-mail para minúsculas e sem espaços', () => {
    expect(emailSchema.parse('  Fulano@Exemplo.COM ')).toBe('fulano@exemplo.com');
  });

  it('recusa senha curta', () => {
    const r = cadastroSchema.safeParse({ nome: 'A', empresa: 'B', email: 'a@b.com', senha: 'curta' });
    expect(r.success).toBe(false);
  });
});
