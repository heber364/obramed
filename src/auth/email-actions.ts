'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { data } from '@/infra/data';
import { emailSender } from '@/infra/email';
import { emailConfirmation } from '@/i18n/pt-BR/email-confirmation';
import { checkEmailCode, sendEmailCode, type SendResult } from './email-code';
import { clientIp } from './ip';
import { currentSession } from './session';

const T = emailConfirmation.server;

export interface ConfirmState {
  error?: string;
  /** The server accepted a new code (used by the screen to restart the countdown). */
  resent?: number;
}

const codeSchema = z.string().regex(/^\d{6}$/);

export async function confirmEmail(_previous: ConfirmState, form: FormData): Promise<ConfirmState> {
  const session = await currentSession();
  if (!session) redirect('/entrar');
  const parsed = codeSchema.safeParse(String(form.get('codigo') ?? '').trim());
  if (!parsed.success) return { error: T.invalidCode };

  const result = await checkEmailCode({ data: data(), userId: session.userId, code: parsed.data });
  if (result === 'confirmed') redirect('/obras');
  return { error: result === 'wrong' ? T.wrongCode : result === 'dead' ? T.deadCode : T.expiredCode };
}

export async function resendEmailCode(): Promise<ConfirmState> {
  const session = await currentSession();
  if (!session) redirect('/entrar');
  const user = await data().users.findById(session.userId);
  if (!user) redirect('/entrar');
  if (user.emailVerifiedAt) redirect('/obras');

  const result = await sendEmailCode({
    data: data(),
    sender: emailSender(),
    user,
    ip: clientIp(await headers()),
  });
  return resendState(result);
}

function resendState(result: SendResult): ConfirmState {
  if (result === 'sent') return { resent: Date.now() };
  if (result === 'wait') return { error: T.wait };
  if (result === 'too_many') return { error: T.tooMany };
  return { error: T.unavailable };
}
