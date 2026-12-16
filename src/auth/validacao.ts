import { z } from 'zod';

// Toda entrada do usuário passa por um esquema antes de chegar ao banco.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: 'E-mail inválido' }).max(254));

// Senha longa vale mais que regra de símbolo (recomendação do NIST 800-63B).
export const senhaSchema = z
  .string()
  .min(10, 'A senha precisa ter pelo menos 10 caracteres')
  .max(128, 'A senha pode ter até 128 caracteres');

export const entrarSchema = z.object({
  email: emailSchema,
  senha: z.string().min(1).max(128),
});

export const cadastroSchema = z.object({
  nome: z.string().trim().min(1, 'Informe seu nome').max(120),
  empresa: z.string().trim().min(1, 'Informe o nome da empresa ou da obra').max(120),
  email: emailSchema,
  senha: senhaSchema,
});
