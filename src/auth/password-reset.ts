import type { EmailSender } from '@/domain/email';
import type { User } from '@/domain/entities';
import type { Data } from '@/domain/repositories';
import { emails } from '@/i18n/pt-BR/emails';
import { renderEmail } from '@/infra/email/layout';
import { checkEmailCode, sendEmailCode } from './email-code';
import { hashPassword } from './password';
import { clearLoginFailures } from './rate-limit';

// Password reset with a code by email (issue 212). It reuses the code rules of issue 211
// (random, hashed, 10 minutes, 5 tries, used once). Nothing here says whether an email
// has an account, and nothing puts the email, the code or the password in a log or error.

const HOUR_MS = 60 * 60 * 1000;
/** Codes asked for, per email and per IP, in one hour. Counted even when the email has no account. */
export const MAX_REQUESTS_PER_EMAIL = 5;
export const MAX_REQUESTS_PER_IP = 20;
/** Codes typed, per email and per IP, in one hour. Counted even when the email has no account. */
export const MAX_TRIES_PER_EMAIL = 10;
export const MAX_TRIES_PER_IP = 30;

async function overLimit(
  data: Data,
  keys: { email: string; ip: string },
  limits: { email: number; ip: number },
  now: Date,
): Promise<boolean> {
  const since = new Date(now.getTime() - HOUR_MS);
  const [byEmail, byIp] = await Promise.all([
    data.loginAttempts.recordAndCount(keys.email, since),
    data.loginAttempts.recordAndCount(keys.ip, since),
  ]);
  return byEmail > limits.email || byIp > limits.ip;
}

/**
 * Step 1: sends a code if the email has an account. The caller answers the person
 * before this runs (or without waiting for it), so the answer and its time are the
 * same for an email with and without an account.
 */
export async function requestPasswordReset(options: {
  data: Data;
  sender: EmailSender;
  email: string;
  ip: string;
  now?: Date;
}): Promise<'sent' | 'ignored'> {
  const { data, sender, email, ip } = options;
  const now = options.now ?? new Date();
  const limited = await overLimit(
    data,
    { email: `reset-ask-email:${email}`, ip: `reset-ask-ip:${ip}` },
    { email: MAX_REQUESTS_PER_EMAIL, ip: MAX_REQUESTS_PER_IP },
    now,
  );
  if (limited) return 'ignored';

  const user = await data.users.findByEmail(email);
  if (!user) return 'ignored';
  const result = await sendEmailCode({
    data,
    sender,
    user,
    ip,
    purpose: 'reset_password',
    now,
    skipHourlyLimit: true,
  });
  return result === 'sent' ? 'sent' : 'ignored';
}

export type ResetResult = { status: 'reset'; user: User } | { status: 'bad_code' } | { status: 'too_many' };

/**
 * Step 2: checks the code and saves the new password. A wrong code, an expired one, a dead
 * one and an email without an account all give `bad_code`. The password is hashed first
 * in every case, so the time is the same too.
 */
export async function resetPassword(options: {
  data: Data;
  email: string;
  code: string;
  password: string;
  ip: string;
  now?: Date;
}): Promise<ResetResult> {
  const { data, email, code, password, ip } = options;
  const now = options.now ?? new Date();
  const limited = await overLimit(
    data,
    { email: `reset-try-email:${email}`, ip: `reset-try-ip:${ip}` },
    { email: MAX_TRIES_PER_EMAIL, ip: MAX_TRIES_PER_IP },
    now,
  );
  if (limited) return { status: 'too_many' };

  const passwordHash = await hashPassword(password);
  const user = await data.users.findByEmail(email);
  if (!user) return { status: 'bad_code' };

  const checked = await checkEmailCode({ data, userId: user.id, code, purpose: 'reset_password', now });
  if (checked !== 'confirmed') return { status: 'bad_code' };

  await data.users.resetPassword(user.id, passwordHash, now);
  // Whoever had the old password is logged out everywhere.
  await data.sessions.removeAllOfUser(user.id);
  await clearLoginFailures(data.loginAttempts, email);
  return { status: 'reset', user };
}

/** "Your password was changed" notice. No link, nothing that changes anything. */
export async function sendPasswordChangedNotice(sender: EmailSender, to: string): Promise<void> {
  const T = emails.passwordChanged;
  const { html, text } = renderEmail({ title: T.title, paragraphs: [T.intro, T.warning] });
  await sender.send({ type: 'password-changed', to, subject: T.subject, html, text });
}
