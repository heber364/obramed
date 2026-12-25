'use server';

import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { data } from '@/infra/data';
import { emailSender } from '@/infra/email';
import { env } from '@/lib/env';
import { auth } from '@/i18n/pt-BR/auth';
import { sendEmailCode } from './email-code';
import { clearLoginFailures, canTryLogin, recordLoginFailure } from './rate-limit';
import { clientIp } from './ip';
import { verifyPassword, hashPassword, dummyHashForUnknownEmail } from './password';
import { createSession, endSession } from './session';
import { signUpSchema, signInSchema } from './validation';

// The session already exists when the code is sent. If the email provider fails, the
// person still goes to the code screen, which has "Enviar outro código". No 500.
async function trySendEmailCode(send: () => Promise<unknown>): Promise<void> {
  try {
    await send();
  } catch {
    // Nothing is logged here: the guarded sender already logs only type and result.
  }
}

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
  const repo = data();

  if (!(await canTryLogin(repo.loginAttempts, email, ip))) {
    return { error: auth.server.blocked };
  }

  const user = await repo.users.findByEmail(email);
  const passwordMatches = await verifyPassword(
    user?.passwordHash ?? (await dummyHashForUnknownEmail()),
    password,
  );
  if (!user || !passwordMatches) {
    await recordLoginFailure(repo.loginAttempts, email, ip);
    return genericError;
  }

  const [companyId] = await repo.companiesOfUser(user.id);
  if (!companyId) return genericError;

  await clearLoginFailures(repo.loginAttempts, email);
  await createSession(user.id, companyId);
  // Accounts that existed before the confirmation (or never confirmed) get a code on
  // the next login. The send result does not matter here: the screen has "Enviar outro código".
  if (env.EMAIL_VERIFICATION_REQUIRED && !user.emailVerifiedAt) {
    await trySendEmailCode(() => sendEmailCode({ data: repo, sender: emailSender(), user, ip }));
    redirect('/confirmar-email');
  }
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
  const result = await data().createAccount({
    userId: userId,
    companyId: companyId,
    email,
    name: name,
    companyName: company,
    passwordHash: await hashPassword(password),
  });
  if (result === 'email_em_uso') return { error: auth.server.emailInUse };

  await createSession(userId, companyId);
  if (env.EMAIL_VERIFICATION_REQUIRED) {
    const ip = await requestIp();
    await trySendEmailCode(() =>
      sendEmailCode({ data: data(), sender: emailSender(), user: { id: userId, email }, ip }),
    );
    redirect('/confirmar-email');
  }
  redirect('/obras');
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect('/entrar');
}

async function requestIp(): Promise<string> {
  return clientIp(await headers());
}
