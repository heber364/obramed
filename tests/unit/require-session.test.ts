import { beforeEach, describe, expect, it, vi } from 'vitest';

// Issue 211: with the flag on, a session whose email is not confirmed does not reach
// company data. Everything the gate talks to is replaced here.
const state = vi.hoisted(() => ({
  session: { idHash: 'h', userId: 'u1', companyId: 'c1', expiresAt: new Date() } as unknown,
  user: { id: 'u1', emailVerifiedAt: null } as { id: string; emailVerifiedAt: Date | null } | undefined,
  required: false,
}));

vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
vi.mock('@/auth/session', () => ({ currentSession: async () => state.session }));
vi.mock('@/infra/data', () => ({ data: () => ({ users: { findById: async () => state.user } }) }));
vi.mock('@/lib/env', () => ({
  env: {
    get EMAIL_VERIFICATION_REQUIRED() {
      return state.required;
    },
  },
}));

import { requireSession } from '@/auth/require-session';

describe('requireSession with email confirmation (issue 211)', () => {
  beforeEach(() => {
    state.session = { idHash: 'h', userId: 'u1', companyId: 'c1', expiresAt: new Date() };
    state.user = { id: 'u1', emailVerifiedAt: null };
    state.required = false;
  });

  it('without a session, goes to the login', async () => {
    state.session = null;
    await expect(requireSession()).rejects.toThrow('REDIRECT:/entrar');
  });

  it('flag off: an unconfirmed session passes', async () => {
    await expect(requireSession()).resolves.toMatchObject({ userId: 'u1' });
  });

  it('flag on: an unconfirmed session is sent to the confirmation screen', async () => {
    state.required = true;
    await expect(requireSession()).rejects.toThrow('REDIRECT:/confirmar-email');
  });

  it('flag on: a user that does not exist is also sent there', async () => {
    state.required = true;
    state.user = undefined;
    await expect(requireSession()).rejects.toThrow('REDIRECT:/confirmar-email');
  });

  it('flag on: a confirmed session passes', async () => {
    state.required = true;
    state.user = { id: 'u1', emailVerifiedAt: new Date() };
    await expect(requireSession()).resolves.toMatchObject({ userId: 'u1' });
  });
});
