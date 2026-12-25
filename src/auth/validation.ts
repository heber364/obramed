import { z } from 'zod';
import { auth } from '@/i18n/pt-BR/auth';

// Every user input goes through a schema before reaching the database.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: auth.validation.invalidEmail }).max(254));

// A long password beats a symbol rule (NIST 800-63B recommendation).
export const passwordSchema = z
  .string()
  .min(10, auth.validation.passwordShort)
  .max(128, auth.validation.passwordLong);

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export const signUpSchema = z.object({
  name: z.string().trim().min(1, auth.validation.nameRequired).max(120),
  company: z.string().trim().min(1, auth.validation.companyRequired).max(120),
  email: emailSchema,
  password: passwordSchema,
});
