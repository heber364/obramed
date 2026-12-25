import { describe, expect, it } from 'vitest';
import { signUpSchema, emailSchema } from '@/auth/validation';

describe('validação', () => {
  it('normaliza o e-mail para minúsculas e sem espaços', () => {
    expect(emailSchema.parse('  Fulano@Exemplo.COM ')).toBe('fulano@exemplo.com');
  });

  it('recusa senha curta', () => {
    const r = signUpSchema.safeParse({ name: 'A', company: 'B', email: 'a@b.com', password: 'curta' });
    expect(r.success).toBe(false);
  });
});
