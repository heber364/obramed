import 'server-only';
import type { EmailSender } from '@/domain/email';
import { env } from '@/lib/env';
import { guardEmailSender } from './email/guarded-email';
import { createMemoryEmailSender } from './email/memory-email';
import { createResendEmailSender } from './email/resend-email';

/**
 * Single place where the app chooses how email goes out (issue 210). With
 * RESEND_API_KEY it is Resend; without it (local development, CI) the in-memory
 * adapter. In both, EMAIL_ALLOWED_RECIPIENTS filters the addresses, and the log
 * has only the type and the result.
 */
let instance: EmailSender | undefined;

export function emailSender(): EmailSender {
  instance ??= guardEmailSender(
    env.RESEND_API_KEY
      ? createResendEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM)
      : createMemoryEmailSender(),
    {
      allowed: env.EMAIL_ALLOWED_RECIPIENTS,
      log: (type, result) => console.info(JSON.stringify({ event: 'email', type, result })),
    },
  );
  return instance;
}
