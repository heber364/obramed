import { EmailUnavailable, type EmailMessage, type EmailSender } from '@/domain/email';

/**
 * Adapter for the EmailSender port on Resend (issue 210): one HTTPS call, no SDK.
 * The key goes only in the Authorization header. Nothing from the message or from
 * Resend's answer is logged or put in the error: they carry personal data.
 */
export const RESEND_URL = 'https://api.resend.com/emails';

/** Only what is needed from fetch, so tests can swap it. */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 10_000;

export function createResendEmailSender(key: string, from: string, find: Fetch = fetch): EmailSender {
  return {
    async send(message: EmailMessage) {
      let response: Response;
      try {
        response = await find(RESEND_URL, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            'User-Agent': 'obramed',
          },
          body: JSON.stringify({
            from,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: 'no-store',
        });
      } catch {
        throw new EmailUnavailable('sem resposta');
      }
      if (!response.ok) throw new EmailUnavailable(`HTTP ${response.status}`);
    },
  };
}
