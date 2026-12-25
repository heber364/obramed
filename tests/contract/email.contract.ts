/**
 * Contract tests of the email port (src/domain/email.ts).
 * EVERY adapter must pass here: today Resend (with a fake fetch) and the in-memory one.
 */
import { describe, expect, it } from 'vitest';
import { EmailUnavailable, type EmailMessage, type EmailSender } from '@/domain/email';

export interface EmailHarness {
  sender: EmailSender;
  /** Messages the provider received, in order. */
  delivered(): { to: string; subject: string; html: string; text: string }[];
  /** From now on the provider fails. */
  breakProvider(): void;
}

const message: EmailMessage = {
  type: 'test',
  to: 'pessoa@exemplo.invalid',
  subject: 'Assunto de teste',
  html: '<p>Olá</p>',
  text: 'Olá',
};

export function testEmailContract(name: string, create: () => EmailHarness) {
  describe(`EmailSender contract: ${name}`, () => {
    it('delivers the message with recipient, subject, html and text', async () => {
      const h = create();
      await expect(h.sender.send(message)).resolves.toBeUndefined();
      expect(h.delivered()).toEqual([
        { to: message.to, subject: message.subject, html: message.html, text: message.text },
      ]);
    });

    it('delivers two messages in order', async () => {
      const h = create();
      await h.sender.send(message);
      await h.sender.send({ ...message, subject: 'Segundo' });
      expect(h.delivered().map((m) => m.subject)).toEqual([message.subject, 'Segundo']);
    });

    it('fails with EmailUnavailable when the provider fails', async () => {
      const h = create();
      h.breakProvider();
      await expect(h.sender.send(message)).rejects.toBeInstanceOf(EmailUnavailable);
      expect(h.delivered()).toEqual([]);
    });
  });
}
