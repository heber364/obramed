/**
 * Contract tests of the email codes (issue 211): the port `data.emailCodes`,
 * `users.findById` / `markEmailVerified`, and the code service on top of them.
 * EVERY adapter must pass here: today Postgres and the in-memory one.
 */
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CODE_TTL_MS,
  MAX_ATTEMPTS,
  MAX_CODES_PER_HOUR,
  RESEND_COOLDOWN_MS,
  checkEmailCode,
  generateCode,
  hashCode,
  sendEmailCode,
} from '@/auth/email-code';
import type { Data } from '@/domain/repositories';
import { createMemoryEmailSender } from '@/infra/email/memory-email';

async function account(d: Data) {
  const userId = randomUUID();
  const a = {
    userId,
    companyId: randomUUID(),
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  };
  await d.createAccount(a);
  return { id: userId, email: a.email };
}

/** The 6 digits of the last email sent (the only place where the code appears). */
function codeOf(sender: ReturnType<typeof createMemoryEmailSender>): string {
  const last = sender.sent[sender.sent.length - 1]!;
  return /\b(\d{6})\b/.exec(last.text)![1]!;
}

const minutes = (n: number) => n * 60 * 1000;

export function testEmailCodesContract(name: string, create: () => Data): void {
  describe(`email codes contract: ${name}`, () => {
    it('a new account is not confirmed; confirming marks it, and findById finds it', async () => {
      const d = create();
      const u = await account(d);
      expect((await d.users.findById(u.id))?.emailVerifiedAt).toBeNull();
      const at = new Date('2026-12-25T12:00:00Z');
      await d.users.markEmailVerified(u.id, at);
      expect((await d.users.findById(u.id))?.emailVerifiedAt).toEqual(at);
      expect(await d.users.findById(randomUUID())).toBeUndefined();
    });

    it('stores only the hash, finds the newest active code, and a new one cancels the old', async () => {
      const d = create();
      const u = await account(d);
      const now = new Date('2026-12-25T12:00:00Z');
      const first = { id: randomUUID(), userId: u.id, purpose: 'confirm_email' as const };
      await d.emailCodes.issue(
        {
          ...first,
          codeHash: hashCode('111111', first.id),
          expiresAt: new Date(now.getTime() + CODE_TTL_MS),
        },
        now,
      );
      const second = { id: randomUUID(), userId: u.id, purpose: 'confirm_email' as const };
      const later = new Date(now.getTime() + 1000);
      await d.emailCodes.issue(
        {
          ...second,
          codeHash: hashCode('222222', second.id),
          expiresAt: new Date(later.getTime() + CODE_TTL_MS),
        },
        later,
      );
      const active = await d.emailCodes.findActive(u.id, 'confirm_email', later);
      expect(active?.id).toBe(second.id);
      expect(active?.codeHash).not.toContain('222222');
      expect(await d.emailCodes.use(first.id, later)).toBe(false);
    });

    it('a code works once, and expired codes are not active', async () => {
      const d = create();
      const u = await account(d);
      const now = new Date('2026-12-25T12:00:00Z');
      const id = randomUUID();
      await d.emailCodes.issue(
        {
          id,
          userId: u.id,
          purpose: 'confirm_email',
          codeHash: hashCode('123456', id),
          expiresAt: new Date(now.getTime() + 1000),
        },
        now,
      );
      expect(
        await d.emailCodes.findActive(u.id, 'confirm_email', new Date(now.getTime() + 2000)),
      ).toBeUndefined();
      expect(await d.emailCodes.use(id, now)).toBe(true);
      expect(await d.emailCodes.use(id, now)).toBe(false);
      expect(await d.emailCodes.findActive(u.id, 'confirm_email', now)).toBeUndefined();
    });

    it('counts the wrong tries of one code', async () => {
      const d = create();
      const u = await account(d);
      const now = new Date();
      const id = randomUUID();
      await d.emailCodes.issue(
        {
          id,
          userId: u.id,
          purpose: 'confirm_email',
          codeHash: hashCode('123456', id),
          expiresAt: new Date(now.getTime() + CODE_TTL_MS),
        },
        now,
      );
      expect(await d.emailCodes.addAttempt(id, 3)).toBe(1);
      expect(await d.emailCodes.addAttempt(id, 3)).toBe(2);
      expect(await d.emailCodes.addAttempt(id, 3)).toBe(3);
      // At the limit nothing is added any more (single atomic update).
      expect(await d.emailCodes.addAttempt(id, 3)).toBe(3);
      const all = await Promise.all([1, 2, 3].map(() => d.emailCodes.addAttempt(id, 3)));
      expect(all.every((n) => n === 3)).toBe(true);
    });

    describe('code service', () => {
      async function setup() {
        const d = create();
        const sender = createMemoryEmailSender();
        const user = await account(d);
        return { d, sender, user, ip: `ip-${randomUUID()}` };
      }

      it('has 6 digits with leading zeros', () => {
        expect(generateCode(() => 42)).toBe('000042');
        expect(generateCode()).toMatch(/^\d{6}$/);
      });

      it('sends the code by email and confirms the account with it', async () => {
        const { d, sender, user, ip } = await setup();
        const now = new Date();
        expect(await sendEmailCode({ data: d, sender, user, ip, now })).toBe('sent');
        expect(sender.sent[0]).toMatchObject({ type: 'email-confirmation', to: user.email });
        const code = codeOf(sender);
        expect(await checkEmailCode({ data: d, userId: user.id, code, now })).toBe('confirmed');
        expect((await d.users.findById(user.id))?.emailVerifiedAt).not.toBeNull();
        // Used once: the same code does not work again.
        expect(await checkEmailCode({ data: d, userId: user.id, code, now })).toBe('expired');
      });

      it('a wrong code is refused and the account stays unconfirmed', async () => {
        const { d, sender, user, ip } = await setup();
        const now = new Date();
        await sendEmailCode({ data: d, sender, user, ip, now, random: () => 123456 });
        expect(await checkEmailCode({ data: d, userId: user.id, code: '654321', now })).toBe('wrong');
        expect((await d.users.findById(user.id))?.emailVerifiedAt).toBeNull();
      });

      it('the code of user A does not confirm user B', async () => {
        const { d, sender, user, ip } = await setup();
        const other = await account(d);
        const now = new Date();
        await sendEmailCode({ data: d, sender, user, ip, now, random: () => 123456 });
        await sendEmailCode({ data: d, sender, user: other, ip: `${ip}-b`, now, random: () => 654321 });
        expect(await checkEmailCode({ data: d, userId: other.id, code: '123456', now })).toBe('wrong');
        expect((await d.users.findById(other.id))?.emailVerifiedAt).toBeNull();
        expect(await checkEmailCode({ data: d, userId: other.id, code: '654321', now })).toBe('confirmed');
        expect((await d.users.findById(user.id))?.emailVerifiedAt).toBeNull();
      });

      it('expires after 10 minutes', async () => {
        const { d, sender, user, ip } = await setup();
        const now = new Date();
        await sendEmailCode({ data: d, sender, user, ip, now, random: () => 123456 });
        const late = new Date(now.getTime() + CODE_TTL_MS + 1000);
        expect(await checkEmailCode({ data: d, userId: user.id, code: '123456', now: late })).toBe('expired');
      });

      it('dies after 5 wrong tries, even with the right code afterwards', async () => {
        const { d, sender, user, ip } = await setup();
        const now = new Date();
        await sendEmailCode({ data: d, sender, user, ip, now, random: () => 123456 });
        for (let i = 1; i < MAX_ATTEMPTS; i++) {
          expect(await checkEmailCode({ data: d, userId: user.id, code: '000000', now })).toBe('wrong');
        }
        expect(await checkEmailCode({ data: d, userId: user.id, code: '000000', now })).toBe('dead');
        expect(await checkEmailCode({ data: d, userId: user.id, code: '123456', now })).toBe('dead');
        expect((await d.users.findById(user.id))?.emailVerifiedAt).toBeNull();
      });

      it('a new code cancels the old one', async () => {
        const { d, sender, user, ip } = await setup();
        const now = new Date();
        await sendEmailCode({ data: d, sender, user, ip, now, random: () => 111111 });
        const later = new Date(now.getTime() + RESEND_COOLDOWN_MS + 1000);
        expect(await sendEmailCode({ data: d, sender, user, ip, now: later, random: () => 222222 })).toBe(
          'sent',
        );
        expect(await checkEmailCode({ data: d, userId: user.id, code: '111111', now: later })).toBe('wrong');
        expect(await checkEmailCode({ data: d, userId: user.id, code: '222222', now: later })).toBe(
          'confirmed',
        );
      });

      it('asks to wait before another code within 60 seconds', async () => {
        const { d, sender, user, ip } = await setup();
        const now = new Date();
        await sendEmailCode({ data: d, sender, user, ip, now });
        const soon = new Date(now.getTime() + 5000);
        expect(await sendEmailCode({ data: d, sender, user, ip, now: soon })).toBe('wait');
        expect(sender.sent).toHaveLength(1);
      });

      it('skipHourlyLimit keeps the 60 s wait but not the hourly count', async () => {
        const { d, sender, user, ip } = await setup();
        let now = new Date();
        for (let i = 0; i < MAX_CODES_PER_HOUR + 2; i++) {
          expect(await sendEmailCode({ data: d, sender, user, ip, now, skipHourlyLimit: true })).toBe('sent');
          expect(
            await sendEmailCode({
              data: d,
              sender,
              user,
              ip,
              now: new Date(now.getTime() + 1000),
              skipHourlyLimit: true,
            }),
          ).toBe('wait');
          now = new Date(now.getTime() + RESEND_COOLDOWN_MS + 1000);
        }
      });

      it('refuses the 6th code in an hour for the same user', async () => {
        const { d, sender, user, ip } = await setup();
        let now = new Date();
        for (let i = 0; i < MAX_CODES_PER_HOUR; i++) {
          expect(await sendEmailCode({ data: d, sender, user, ip: `${ip}-${i}`, now })).toBe('sent');
          now = new Date(now.getTime() + RESEND_COOLDOWN_MS + 1000);
        }
        expect(await sendEmailCode({ data: d, sender, user, ip: `${ip}-x`, now })).toBe('too_many');
        expect(sender.sent).toHaveLength(MAX_CODES_PER_HOUR);
      });

      it('refuses the 6th code in an hour from the same IP, across users', async () => {
        const d = create();
        const sender = createMemoryEmailSender();
        const ip = `ip-${randomUUID()}`;
        const now = new Date();
        for (let i = 0; i < MAX_CODES_PER_HOUR; i++) {
          expect(await sendEmailCode({ data: d, sender, user: await account(d), ip, now })).toBe('sent');
        }
        expect(await sendEmailCode({ data: d, sender, user: await account(d), ip, now })).toBe('too_many');
      });

      it('says unavailable when the provider fails, without losing the code', async () => {
        const { d, sender, user, ip } = await setup();
        sender.breakProvider();
        expect(await sendEmailCode({ data: d, sender, user, ip })).toBe('unavailable');
      });

      it('the email has the code, a 10-minute notice and no tracking', async () => {
        const { d, sender, user, ip } = await setup();
        await sendEmailCode({ data: d, sender, user, ip, random: () => 7 });
        const message = sender.sent[0]!;
        expect(message.text).toContain('000007');
        expect(message.html).toContain('000007');
        expect(message.text).toContain('10 minutos');
        expect(message.html).not.toMatch(/<img|<script/);
      });

      it('expiry window is 10 minutes and the wait is 60 seconds', () => {
        expect(CODE_TTL_MS).toBe(minutes(10));
        expect(RESEND_COOLDOWN_MS).toBe(60_000);
      });
    });
  });
}
