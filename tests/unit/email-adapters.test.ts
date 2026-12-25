import { describe, expect, it } from 'vitest';
import { createMemoryEmailSender } from '@/infra/email/memory-email';
import { createResendEmailSender, type Fetch } from '@/infra/email/resend-email';
import { testEmailContract, type EmailHarness } from '../contract/email.contract';

testEmailContract('em memória', (): EmailHarness => {
  const memory = createMemoryEmailSender();
  return {
    sender: memory,
    delivered: () => memory.sent.map(({ to, subject, html, text }) => ({ to, subject, html, text })),
    breakProvider: () => memory.breakProvider(),
  };
});

testEmailContract('Resend (fetch falso)', (): EmailHarness => {
  const received: { to: string; subject: string; html: string; text: string }[] = [];
  let broken = false;
  const fake: Fetch = async (_url, init) => {
    if (broken) return new Response('{}', { status: 500 });
    const body = JSON.parse(String(init.body));
    received.push({ to: body.to[0], subject: body.subject, html: body.html, text: body.text });
    return new Response('{"id":"x"}', { status: 200 });
  };
  return {
    sender: createResendEmailSender('chave-falsa', 'OBRAMED <onboarding@resend.dev>', fake),
    delivered: () => received,
    breakProvider: () => {
      broken = true;
    },
  };
});

describe('Resend adapter request (issue 210)', () => {
  const message = { type: 'test', to: 'a@exemplo.invalid', subject: 'S', html: '<p>h</p>', text: 't' };

  it('POSTs to the Resend address with the key in Authorization, no cache, with timeout', async () => {
    let seen: { url: string; init: RequestInit } | undefined;
    const fake: Fetch = async (url, init) => {
      seen = { url, init };
      return new Response('{}', { status: 200 });
    };
    await createResendEmailSender('chave-falsa', 'OBRAMED <onboarding@resend.dev>', fake).send(message);
    expect(seen?.url).toBe('https://api.resend.com/emails');
    expect(seen?.init.method).toBe('POST');
    expect(seen?.init.cache).toBe('no-store');
    expect(seen?.init.signal).toBeInstanceOf(AbortSignal);
    expect((seen?.init.headers as Record<string, string>).Authorization).toBe('Bearer chave-falsa');
    expect(JSON.parse(String(seen?.init.body))).toEqual({
      from: 'OBRAMED <onboarding@resend.dev>',
      to: ['a@exemplo.invalid'],
      subject: 'S',
      html: '<p>h</p>',
      text: 't',
    });
  });

  it.each([400, 403, 429, 500, 503])('answers HTTP %i with EmailUnavailable', async (status) => {
    const fake: Fetch = async () => new Response('{"message":"a@exemplo.invalid"}', { status });
    const error = await createResendEmailSender('k', 'f', fake)
      .send(message)
      .catch((e) => e);
    expect(error.name).toBe('EmailUnavailable');
    expect(error.message).toContain(String(status));
    expect(error.message).not.toContain('exemplo.invalid');
  });

  it('answers a timeout or network failure with EmailUnavailable', async () => {
    const fake: Fetch = async () => {
      throw new DOMException('timeout', 'TimeoutError');
    };
    const error = await createResendEmailSender('k', 'f', fake)
      .send(message)
      .catch((e) => e);
    expect(error.name).toBe('EmailUnavailable');
  });
});
