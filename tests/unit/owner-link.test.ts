import { describe, expect, it } from 'vitest';
import { LINK_TOKEN_FORMAT, generateLinkToken, hashLinkToken } from '@/auth/token';
import {
  LINK_HEADERS,
  PHOTOS_PER_IP,
  VISITS_PER_IP,
  archiveProject,
  buildOwnerLink,
  linkExpired,
  validUntilFor,
  visitWithinLimit,
} from '@/domain/rules/owner-link';
import { createMemoryData } from '@/infra/memory/memory-data';

const now = new Date('2026-12-16T20:40:00Z');
const DAY = 86_400_000;

describe('owner link rules', () => {
  it('validity of 90 and 30 days, and "until archived" with a 1-year ceiling', () => {
    expect(validUntilFor('days_90', now).getTime() - now.getTime()).toBe(90 * DAY);
    expect(validUntilFor('days_30', now).getTime() - now.getTime()).toBe(30 * DAY);
    expect(validUntilFor('until_archived', now).getTime() - now.getTime()).toBe(365 * DAY);
  });

  it('the link expires at the instant of validity', () => {
    expect(linkExpired({ validUntil: new Date(now.getTime() + 1) }, now)).toBe(false);
    expect(linkExpired({ validUntil: now }, now)).toBe(true);
  });

  it('32-byte base64url token, and the database only receives the 32 bytes of the sha256', () => {
    const token = generateLinkToken();
    expect(token).toMatch(LINK_TOKEN_FORMAT);
    expect(generateLinkToken()).not.toBe(token);
    expect(hashLinkToken(token)).toHaveLength(32);
    expect(hashLinkToken(token).equals(hashLinkToken(token))).toBe(true);
  });

  it('up to 60 visits per IP pass; the 61st does not, and another IP is not affected', async () => {
    const d = createMemoryData();
    for (let i = 0; i < VISITS_PER_IP; i++)
      expect(await visitWithinLimit(d.loginAttempts, '203.0.113.7')).toBe(true);
    expect(await visitWithinLimit(d.loginAttempts, '203.0.113.7')).toBe(false);
    expect(await visitWithinLimit(d.loginAttempts, '203.0.113.8')).toBe(true);
    // The window moves: 11 minutes later, the same IP passes again.
    expect(await visitWithinLimit(d.loginAttempts, '203.0.113.7', new Date(Date.now() + 11 * 60_000))).toBe(
      true,
    );
  });

  it('photos count in a separate, larger limit', async () => {
    const d = createMemoryData();
    const ip = '203.0.113.9';
    for (let i = 0; i < VISITS_PER_IP; i++) await visitWithinLimit(d.loginAttempts, ip);
    expect(await visitWithinLimit(d.loginAttempts, ip)).toBe(false);
    for (let i = 0; i < PHOTOS_PER_IP; i++)
      expect(await visitWithinLimit(d.loginAttempts, ip, new Date(), 'photo')).toBe(true);
    expect(await visitWithinLimit(d.loginAttempts, ip, new Date(), 'photo')).toBe(false);
  });

  it('archiving the project revokes the link too', async () => {
    const d = createMemoryData();
    const account = {
      userId: crypto.randomUUID(),
      companyId: crypto.randomUUID(),
      email: 'a@teste.invalid',
      name: 'Paulo',
      passwordHash: 'x',
      companyName: 'Lima',
    };
    await d.createAccount(account);
    const ctx = { companyId: account.companyId, userId: account.userId };
    const token = hashLinkToken(generateLinkToken());
    await d.forCompany(ctx, async (r) => {
      const project = await r.projects.create({ name: 'Casa' });
      expect(await buildOwnerLink(r, project.id, token, 'days_90')).toBeDefined();
      expect(await archiveProject(r, project.id)).toBe(true);
      expect(await r.ownerLinks.current(project.id)).toBeUndefined();
      expect(await archiveProject(r, project.id)).toBe(false);
    });
    expect(await d.publicReader.projectForLink(token)).toBeUndefined();
  });

  it('the owner page does not index and does not forward the token', () => {
    expect(LINK_HEADERS).toMatchObject({
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'Cache-Control': 'private, no-store',
    });
  });
});
