'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { z } from 'zod';
import { data } from '@/infra/data';
import { emailSender } from '@/infra/email';
import { env } from '@/lib/env';
import { passwordReset } from '@/i18n/pt-BR/password-reset';
import { clientIp } from './ip';
import { requestPasswordReset, resetPassword, sendPasswordChangedNotice } from './password-reset';
import { clearResetEmail, readResetEmail, writeResetEmail } from './reset-cookie';
import { createSession } from './session';
import { emailSchema, passwordSchema } from './validation';

const T = passwordReset.server;

export interface ResetState {
  error?: string;
}

// The screens exist only behind the same flag as the email confirmation (issue 211): without
// a verified domain, Resend delivers only to Héber.
function requireFlag(): void {
  if (!env.EMAIL_VERIFICATION_REQUIRED) redirect('/entrar');
}

export async function askForResetCode(_previous: ResetState, form: FormData): Promise<ResetState> {
  requireFlag();
  const parsed = emailSchema.safeParse(form.get('email'));
  if (!parsed.success) return { error: T.invalidEmail };
  const email = parsed.data;
  const ip = clientIp(await headers());

  // The answer is the same with or without an account, and it does not wait for the
  // lookup or the email: that work runs after the response.
  after(async () => {
    try {
      await requestPasswordReset({ data: data(), sender: emailSender(), email, ip });
    } catch {
      // Nothing is logged here: the guarded sender already logs only type and result.
    }
  });
  await writeResetEmail(email);
  redirect('/esqueci-a-senha/codigo');
}

const codeSchema = z.string().regex(/^\d{6}$/);

export async function saveNewPassword(_previous: ResetState, form: FormData): Promise<ResetState> {
  requireFlag();
  const email = await readResetEmail();
  if (!email) redirect('/esqueci-a-senha');

  const code = codeSchema.safeParse(String(form.get('code') ?? '').trim());
  if (!code.success) return { error: T.invalidCode };
  const password = passwordSchema.safeParse(form.get('password'));
  if (!password.success) return { error: password.error.issues[0]?.message ?? T.badCode };
  if (form.get('confirmation') !== password.data) return { error: T.mismatch };

  const repo = data();
  const result = await resetPassword({
    data: repo,
    email,
    code: code.data,
    password: password.data,
    ip: clientIp(await headers()),
  });
  if (result.status === 'too_many') return { error: T.tooMany };
  if (result.status === 'bad_code') return { error: T.badCode };

  await clearResetEmail();
  const to = result.user.email;
  after(async () => {
    try {
      await sendPasswordChangedNotice(emailSender(), to);
    } catch {
      // The notice is optional; the password is already changed.
    }
  });
  const [companyId] = await repo.companiesOfUser(result.user.id);
  if (!companyId) redirect('/entrar');
  await createSession(result.user.id, companyId);
  redirect('/obras');
}
