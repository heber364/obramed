import { describe, expect, it } from 'vitest';
import { EmailUnavailable } from '@/domain/email';
import { guardEmailSender, type EmailResult } from '@/infra/email/guarded-email';
import { renderEmail } from '@/infra/email/layout';
import { createMemoryEmailSender } from '@/infra/email/memory-email';

function setup(allowed: string[] | undefined) {
  const memory = createMemoryEmailSender();
  const log: [string, EmailResult][] = [];
  const sender = guardEmailSender(memory, { allowed, log: (type, result) => log.push([type, result]) });
  const message = (to: string) => ({ type: 'confirmation', to, subject: 'S', html: '<p>h</p>', text: 't' });
  return { memory, log, sender, message };
}

describe('email allow-list (issue 210)', () => {
  it('sends to an allowed address, ignoring case and spaces', async () => {
    const { memory, log, sender, message } = setup(['Dono@Exemplo.invalid ']);
    await sender.send(message(' dono@exemplo.invalid'));
    expect(memory.sent).toHaveLength(1);
    expect(log).toEqual([['confirmation', 'sent']]);
  });

  it('does not send to an address outside the list, and answers as if it were sent', async () => {
    const { memory, log, sender, message } = setup(['dono@exemplo.invalid']);
    await expect(sender.send(message('outra@exemplo.invalid'))).resolves.toBeUndefined();
    expect(memory.sent).toHaveLength(0);
    expect(log).toEqual([['confirmation', 'skipped']]);
  });

  it('an empty list sends to nobody', async () => {
    const { memory, sender, message } = setup([]);
    await sender.send(message('dono@exemplo.invalid'));
    expect(memory.sent).toHaveLength(0);
  });

  it('without a list, sends to anyone', async () => {
    const { memory, sender, message } = setup(undefined);
    await sender.send(message('qualquer@exemplo.invalid'));
    expect(memory.sent).toHaveLength(1);
  });

  it('a provider failure is logged as failed and still thrown', async () => {
    const { memory, log, sender, message } = setup(undefined);
    memory.breakProvider();
    await expect(sender.send(message('a@exemplo.invalid'))).rejects.toBeInstanceOf(EmailUnavailable);
    expect(log).toEqual([['confirmation', 'failed']]);
  });

  it('the log has only the type and the result, nothing personal', async () => {
    const lines: string[] = [];
    const sender = guardEmailSender(createMemoryEmailSender(), {
      allowed: ['ok@exemplo.invalid'],
      log: (...args) => lines.push(JSON.stringify(args)),
    });
    await sender.send({
      type: 'confirmation',
      to: 'ok@exemplo.invalid',
      subject: 'Maria, seu código 123456',
      html: '<p>123456</p>',
      text: '123456',
    });
    await sender.send({
      type: 'confirmation',
      to: 'fora@exemplo.invalid',
      subject: 'S',
      html: 'h',
      text: 't',
    });
    const all = lines.join('\n');
    expect(all).not.toMatch(/exemplo\.invalid|Maria|123456/);
    expect(all).toContain('sent');
    expect(all).toContain('skipped');
  });
});

describe('email layout (issue 210)', () => {
  it('escapes the text and has no image, script or tracking', () => {
    const { html, text } = renderEmail({ title: 'Olá <b>', paragraphs: ['A & B "c"'], ignoreNote: true });
    expect(html).toContain('Olá &lt;b&gt;');
    expect(html).toContain('A &amp; B &quot;c&quot;');
    expect(html).not.toMatch(/<img|<script|<a /);
    expect(text).toContain('A & B "c"');
    expect(text).toContain('Equipe OBRAMED');
    expect(text).toContain('pode ignorar este e-mail');
  });
});
