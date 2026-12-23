import { z } from 'zod';
import { auth } from '@/i18n/pt-BR/auth';

// Toda entrada do usuário passa por um esquema antes de chegar ao banco.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: auth.validation.invalidEmail }).max(254));

// Senha longa vale mais que regra de símbolo (recomendação do NIST 800-63B).
export const senhaSchema = z
  .string()
  .min(10, auth.validation.passwordShort)
  .max(128, auth.validation.passwordLong);

export const entrarSchema = z.object({
  email: emailSchema,
  senha: z.string().min(1).max(128),
});

export const cadastroSchema = z.object({
  nome: z.string().trim().min(1, auth.validation.nameRequired).max(120),
  empresa: z.string().trim().min(1, auth.validation.companyRequired).max(120),
  email: emailSchema,
  senha: senhaSchema,
});
