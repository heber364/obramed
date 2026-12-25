import type { EmailSender } from '@/domain/email';

export type EmailResult = 'sent' | 'skipped' | 'failed';

/**
 * Wraps a sender with the recipient allow-list and the log line (issue 210).
 *
 * - `allowed` undefined: no filter. A list (even empty): only those addresses are
 *   sent; any other is NOT sent and counts as sent, so the screen behaves the same
 *   and nobody learns whether an address is allowed.
 * - The log gets only the email type and the result, never the address, name or code.
 */
export function guardEmailSender(
  inner: EmailSender,
  options: { allowed: readonly string[] | undefined; log: (type: string, result: EmailResult) => void },
): EmailSender {
  const allowed = options.allowed?.map(normalize);
  return {
    async send(message) {
      if (allowed && !allowed.includes(normalize(message.to))) {
        options.log(message.type, 'skipped');
        return;
      }
      try {
        await inner.send(message);
      } catch (error) {
        options.log(message.type, 'failed');
        throw error;
      }
      options.log(message.type, 'sent');
    },
  };
}

function normalize(address: string): string {
  return address.trim().toLowerCase();
}
