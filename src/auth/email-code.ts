import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { EmailUnavailable, type EmailSender } from '@/domain/email';
import type { Data, EmailCodePurpose } from '@/domain/repositories';
import { emails } from '@/i18n/pt-BR/emails';
import { renderEmail } from '@/infra/email/layout';

// One-time code sent by email (issue 211; the password reset reuses it). The code is
// never stored, logged or put in an error: only its hash is kept, and the only place
// it appears is the email itself.

export const CODE_TTL_MS = 10 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
export const MAX_CODES_PER_HOUR = 5;
export const RESEND_COOLDOWN_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** 6 digits from a secure random source, with leading zeros. */
export function generateCode(random: (max: number) => number = (max) => randomInt(0, max)): string {
  return String(random(1_000_000)).padStart(6, '0');
}

/** sha256 of the code plus the row id, so equal codes of two rows have different hashes. */
export function hashCode(code: string, id: string): string {
  return createHash('sha256').update(`${code}:${id}`).digest('hex');
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

export type SendResult = 'sent' | 'wait' | 'too_many' | 'unavailable';

export interface SendOptions {
  data: Data;
  sender: EmailSender;
  user: { id: string; email: string };
  ip: string;
  purpose?: EmailCodePurpose;
  now?: Date;
  random?: (max: number) => number;
  /** The caller already applies its own limits (the password reset does); keeps only the 60 s wait. */
  skipHourlyLimit?: boolean;
}

/**
 * Makes a new code, cancels the older ones and sends it. A new code is refused
 * within 60 s of the last one, and after 5 codes per hour per user or per IP.
 */
export async function sendEmailCode(options: SendOptions): Promise<SendResult> {
  const { data, sender, user, ip } = options;
  const purpose = options.purpose ?? 'confirm_email';
  const now = options.now ?? new Date();

  const last = await data.emailCodes.findActive(user.id, purpose, now);
  if (last && now.getTime() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) return 'wait';

  if (!options.skipHourlyLimit) {
    const since = new Date(now.getTime() - HOUR_MS);
    const [byUser, byIp] = await Promise.all([
      data.loginAttempts.recordAndCount(`code-user:${user.id}`, since),
      data.loginAttempts.recordAndCount(`code-ip:${ip}`, since),
    ]);
    if (byUser > MAX_CODES_PER_HOUR || byIp > MAX_CODES_PER_HOUR) return 'too_many';
  }

  const id = randomUUID();
  const code = generateCode(options.random);
  await data.emailCodes.issue(
    {
      id,
      userId: user.id,
      purpose,
      codeHash: hashCode(code, id),
      expiresAt: new Date(now.getTime() + CODE_TTL_MS),
    },
    now,
  );

  const reset = purpose === 'reset_password';
  const T = reset ? emails.passwordReset : emails.confirmation;
  const { html, text } = renderEmail({
    title: T.title,
    paragraphs: [T.intro, code, T.validFor(CODE_TTL_MS / 60_000)],
    ignoreNote: true,
  });
  try {
    await sender.send({
      type: reset ? 'password-reset' : 'email-confirmation',
      to: user.email,
      subject: T.subject,
      html,
      text,
    });
  } catch (error) {
    if (error instanceof EmailUnavailable) return 'unavailable';
    throw error;
  }
  return 'sent';
}

export type CheckResult = 'confirmed' | 'wrong' | 'expired' | 'dead';

/** Checks the code the person typed. 5 tries per code, valid for 10 minutes, used once. */
export async function checkEmailCode(options: {
  data: Data;
  userId: string;
  code: string;
  purpose?: EmailCodePurpose;
  now?: Date;
}): Promise<CheckResult> {
  const { data, userId, code } = options;
  const purpose = options.purpose ?? 'confirm_email';
  const now = options.now ?? new Date();

  const active = await data.emailCodes.findActive(userId, purpose, now);
  if (!active) return 'expired';
  if (active.attempts >= MAX_ATTEMPTS) return 'dead';

  if (!sameHash(hashCode(code, active.id), active.codeHash)) {
    const attempts = await data.emailCodes.addAttempt(active.id, MAX_ATTEMPTS);
    return attempts >= MAX_ATTEMPTS ? 'dead' : 'wrong';
  }
  // The single-use mark decides: with two requests at once, only one wins.
  if (!(await data.emailCodes.use(active.id, now))) return 'expired';
  if (purpose === 'confirm_email') await data.users.markEmailVerified(userId, now);
  return 'confirmed';
}
