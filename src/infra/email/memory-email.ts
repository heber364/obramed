import { EmailUnavailable, type EmailMessage, type EmailSender } from '@/domain/email';

/**
 * In-memory adapter for the EmailSender port (issue 210). Used in tests and in
 * development without RESEND_API_KEY. It keeps what was "sent" in a list.
 */
export interface MemoryEmailSender extends EmailSender {
  readonly sent: readonly EmailMessage[];
  /** Makes the next sends fail the way an unavailable provider does. */
  breakProvider(): void;
}

export function createMemoryEmailSender(): MemoryEmailSender {
  const sent: EmailMessage[] = [];
  let broken = false;
  return {
    sent,
    breakProvider() {
      broken = true;
    },
    async send(message) {
      if (broken) throw new EmailUnavailable('provedor desligado');
      sent.push({ ...message });
    },
  };
}
