'use server';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { dados } from '@/infra/data';
import { auth } from '@/i18n/pt-BR/auth';
import { clearLoginFailures, canTryLogin, recordLoginFailure } from './rate-limit';
import { clientIp } from './ip';
import { verifyPassword, hashPassword, dummyHashForUnknownEmail } from './password';
import { createSession, endSession } from './session';
import { signUpSchema, signInSchema } from './validation';

export interface FormState {
  error?: string;
}

// Next Server Actions already check the request origin (CSRF protection).
// Even so, nothing that comes from the form is trusted: everything goes through zod.
// Note that this file does not know which database exists: it only uses dados().

export async function signIn(_previous: FormState, form: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: form.get('email'), password: form.get('senha') });
  // Same message for every error: we never reveal whether the email exists.
  const genericError = { error: auth.server.wrongLogin };
  if (!parsed.success) return genericError;
  const { email, password } = parsed.data;
  const ip = await requestIp();
  const repo = dados();

  if (!(await canTryLogin(repo.tentativasLogin, email, ip))) {
    return { error: auth.server.blocked };
  }

  const user = await repo.usuarios.buscarPorEmail(email);
  const passwordMatches = await verifyPassword(
    user?.senhaHash ?? (await dummyHashForUnknownEmail()),
    password,
  );
  if (!user || !passwordMatches) {
    await recordLoginFailure(repo.tentativasLogin, email, ip);
    return genericError;
  }

  const [companyId] = await repo.empresasDoUsuario(user.id);
  if (!companyId) return genericError;

  await clearLoginFailures(repo.tentativasLogin, email);
  await createSession(user.id, companyId);
  redirect('/obras');
}

export async function signUp(_previous: FormState, form: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    name: form.get('nome'),
    company: form.get('empresa'),
    email: form.get('email'),
    password: form.get('senha'),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? auth.server.invalidData };
  const { name, company, email, password } = parsed.data;

  const userId = randomUUID();
  const companyId = randomUUID();
  const result = await dados().criarConta({
    usuarioId: userId,
    empresaId: companyId,
    email,
    nome: name,
    nomeEmpresa: company,
    senhaHash: await hashPassword(password),
  });
  if (result === 'email_em_uso') return { error: auth.server.emailInUse };

  await createSession(userId, companyId);
  redirect('/obras');
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect('/entrar');
}

async function requestIp(): Promise<string> {
  return clientIp(await headers());
}
