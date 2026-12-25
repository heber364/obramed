/**
 * Contract tests of the password reset (issue 212): `users.resetPassword`,
 * `sessions.removeAllOfUser` and the service on top of them. EVERY adapter must pass.
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MAX_ATTEMPTS } from '@/auth/email-code';
import {
  MAX_REQUESTS_PER_EMAIL,
  MAX_TRIES_PER_EMAIL,
  requestPasswordReset,
  resetPassword,
} from '@/auth/password-reset';
import { verifyPassword } from '@/auth/password';
import type { Data } from '@/domain/repositories';
import { createMemoryEmailSender } from '@/infra/email/memory-email';

const PASSWORD = 'uma-senha-nova-longa';

async function account(d: Data, name = 'Pessoa') {
  const userId = randomUUID();
  const companyId = randomUUID();
  const email = `${userId}@teste.invalid`;
  await d.createAccount({
    userId,
    companyId,
    email,
    name,
    passwordHash: 'hash-antigo',
    companyName: 'Empresa de teste',
  });
  return { id: userId, companyId, email };
}

const codeOf = (sender: ReturnType<typeof createMemoryEmailSender>) =>
  /\b(\d{6})\b/.exec(sender.sent.at(-1)!.text)![1]!;
const wrongCodeFor = (code: string) => (code === '000000' ? '000001' : '000000');
const minutes = (n: number) => n * 60 * 1000;

export function testPasswordResetContract(name: string, create: () => Data): void {
  describe(`password reset contract: ${name}`, () => {
    it('resetPassword stores the new hash and confirms the email, keeping an earlier confirmation date', async () => {
      const d = create();
      const u = await account(d);
      const first = new Date('2026-12-25T12:00:00Z');
      await d.users.resetPassword(u.id, 'hash-novo', first);
      const after = await d.users.findById(u.id);
      expect(after?.passwordHash).toBe('hash-novo');
      expect(after?.emailVerifiedAt?.toISOString()).toBe(first.toISOString());
      await d.users.resetPassword(u.id, 'hash-outro', new Date('2026-12-26T12:00:00Z'));
      expect((await d.users.findById(u.id))?.emailVerifiedAt?.toISOString()).toBe(first.toISOString());
    });

    it('removeAllOfUser deletes every session of that user and no one else’s', async () => {
      const d = create();
      const a = await account(d);
      const b = await account(d);
      const expiresAt = new Date(Date.now() + minutes(60));
      for (const [hash, u] of [
        ['a1', a],
        ['a2', a],
        ['b1', b],
      ] as const) {
        await d.sessions.create({
          idHash: `${hash}-${a.id}`,
          userId: u.id,
          companyId: u.companyId,
          expiresAt,
        });
      }
      await d.sessions.removeAllOfUser(a.id);
      expect(await d.sessions.find(`a1-${a.id}`)).toBeUndefined();
      expect(await d.sessions.find(`a2-${a.id}`)).toBeUndefined();
      expect(await d.sessions.find(`b1-${a.id}`)).toBeDefined();
    });

    it('an email with an account gets a code; one without gets nothing (and nothing throws)', async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const u = await account(d);
      expect(await requestPasswordReset({ data: d, sender, email: u.email, ip: '1.1.1.1' })).toBe('sent');
      expect(sender.sent).toHaveLength(1);
      expect(sender.sent[0]!.to).toBe(u.email);
      expect(sender.sent[0]!.type).toBe('password-reset');
      const other = await requestPasswordReset({
        data: d,
        sender,
        email: `${randomUUID()}@nao-existe.invalid`,
        ip: '1.1.1.1',
      });
      expect(other).toBe('ignored');
      expect(sender.sent).toHaveLength(1);
    });

    it('the right code sets the new password, logs the person out everywhere and confirms the email', async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const u = await account(d);
      const expiresAt = new Date(Date.now() + minutes(60));
      await d.sessions.create({ idHash: `old-${u.id}`, userId: u.id, companyId: u.companyId, expiresAt });
      await requestPasswordReset({ data: d, sender, email: u.email, ip: '2.2.2.2' });

      const result = await resetPassword({
        data: d,
        email: u.email,
        code: codeOf(sender),
        password: PASSWORD,
        ip: '2.2.2.2',
      });
      expect(result.status).toBe('reset');
      const user = await d.users.findById(u.id);
      expect(await verifyPassword(user!.passwordHash, PASSWORD)).toBe(true);
      expect(user!.emailVerifiedAt).not.toBeNull();
      expect(await d.sessions.find(`old-${u.id}`)).toBeUndefined();
    });

    it('a code works once', async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const u = await account(d);
      await requestPasswordReset({ data: d, sender, email: u.email, ip: '3.3.3.3' });
      const code = codeOf(sender);
      const args = { data: d, email: u.email, code, password: PASSWORD, ip: '3.3.3.3' };
      expect((await resetPassword(args)).status).toBe('reset');
      expect((await resetPassword(args)).status).toBe('bad_code');
    });

    it('an expired code, a wrong code and an unknown email all give the same answer', async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const u = await account(d);
      await requestPasswordReset({ data: d, sender, email: u.email, ip: '4.4.4.4' });
      const code = codeOf(sender);
      const base = { data: d, password: PASSWORD, ip: '4.4.4.4' };
      expect(await resetPassword({ ...base, email: u.email, code: wrongCodeFor(code) })).toEqual({
        status: 'bad_code',
      });
      expect(
        await resetPassword({ ...base, email: u.email, code, now: new Date(Date.now() + minutes(11)) }),
      ).toEqual({ status: 'bad_code' });
      expect(await resetPassword({ ...base, email: 'ninguem@nao-existe.invalid', code })).toEqual({
        status: 'bad_code',
      });
      // None of them changed the password.
      expect((await d.users.findById(u.id))!.passwordHash).toBe('hash-antigo');
    });

    it(`after ${MAX_ATTEMPTS} wrong tries the code is dead, even the right one`, async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const u = await account(d);
      await requestPasswordReset({ data: d, sender, email: u.email, ip: '5.5.5.5' });
      const code = codeOf(sender);
      const base = { data: d, email: u.email, password: PASSWORD, ip: '5.5.5.5' };
      for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
        expect((await resetPassword({ ...base, code: wrongCodeFor(code) })).status).toBe('bad_code');
      }
      expect((await resetPassword({ ...base, code })).status).toBe('bad_code');
      expect((await d.users.findById(u.id))!.passwordHash).toBe('hash-antigo');
    });

    it("user A's code does not reset user B", async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const a = await account(d);
      const b = await account(d);
      await requestPasswordReset({ data: d, sender, email: a.email, ip: '6.6.6.6' });
      await requestPasswordReset({ data: d, sender, email: b.email, ip: '6.6.6.7' });
      const codeA = sender.sent.find((m) => m.to === a.email)!.text.match(/\b(\d{6})\b/)![1]!;
      const result = await resetPassword({
        data: d,
        email: b.email,
        code: codeA,
        password: PASSWORD,
        ip: '6.6.6.7',
      });
      expect(result.status).toBe('bad_code');
      expect((await d.users.findById(b.id))!.passwordHash).toBe('hash-antigo');
    });

    it('a confirmation code does not reset a password (the purposes are separate)', async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const u = await account(d);
      const { sendEmailCode } = await import('@/auth/email-code');
      await sendEmailCode({ data: d, sender, user: u, ip: '7.7.7.7' });
      const result = await resetPassword({
        data: d,
        email: u.email,
        code: codeOf(sender),
        password: PASSWORD,
        ip: '7.7.7.7',
      });
      expect(result.status).toBe('bad_code');
    });

    it(`asking for codes is limited per email (${MAX_REQUESTS_PER_EMAIL} per hour), with no hint to the caller`, async () => {
      const d = create();
      const sender = createMemoryEmailSender();
      const u = await account(d);
      const start = Date.now();
      for (let i = 0; i <= MAX_REQUESTS_PER_EMAIL + 2; i += 1) {
        // Each ask is 61 s after the last, so only the hourly limit can stop it.
        await requestPasswordReset({
          data: d,
          sender,
          email: u.email,
          ip: `8.8.8.${i}`,
          now: new Date(start + i * 61_000),
        });
      }
      expect(sender.sent.length).toBe(MAX_REQUESTS_PER_EMAIL);
    });

    it(`typing codes is limited per email (${MAX_TRIES_PER_EMAIL} per hour), even for an email without an account`, async () => {
      const d = create();
      const email = `${randomUUID()}@nao-existe.invalid`;
      const results: string[] = [];
      for (let i = 0; i <= MAX_TRIES_PER_EMAIL; i += 1) {
        results.push(
          (await resetPassword({ data: d, email, code: '123456', password: PASSWORD, ip: `9.9.9.${i}` }))
            .status,
        );
      }
      expect(results.slice(0, MAX_TRIES_PER_EMAIL).every((r) => r === 'bad_code')).toBe(true);
      expect(results.at(-1)).toBe('too_many');
    });
  });
}
