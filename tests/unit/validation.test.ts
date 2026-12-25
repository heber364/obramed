import { describe, expect, it } from 'vitest';
import { signUpSchema, emailSchema } from '@/auth/validation';

describe('validation', () => {
  it('normalizes the email to lowercase and without spaces', () => {
    expect(emailSchema.parse('  Fulano@Exemplo.COM ')).toBe('fulano@exemplo.com');
  });

  it('refuses a short password', () => {
    const r = signUpSchema.safeParse({ name: 'A', company: 'B', email: 'a@b.com', password: 'curta' });
    expect(r.success).toBe(false);
  });
});
