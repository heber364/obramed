// Sign out (issue 62): the Sign out button calls the signOut() Server Action. These tests
// prove that signing out ends the session on the server (not just deleting the cookie), that
// the old cookie no longer opens protected pages and that it is possible to sign in
// again. They use the in-memory adapter and a fake "browser" (the next/headers
// cookie jar), with no database and no Next running.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryData } from '@/infra/memory/memory-data';
import type { Data } from '@/domain/repositories';

const state = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  dados: undefined as unknown as Data,
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = state.cookies.get(name);
      return value === undefined ? undefined : { name: name, value };
    },
    set: (name: string, amount: string) => {
      state.cookies.set(name, amount);
    },
    delete: (name: string) => {
      state.cookies.delete(name);
    },
  }),
  headers: async () => new Headers(),
}));

// Next's redirect() interrupts the action with an exception; here it carries the destination.
class Redirected extends Error {
  constructor(public destination: string) {
    super(`redirect ${destination}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (destination: string) => {
    throw new Redirected(destination);
  },
}));

vi.mock('@/infra/data', () => ({ data: () => state.dados }));
// Email confirmation (issue 211) is off here: this file is about the session only.
vi.mock('@/lib/env', () => ({ env: { EMAIL_VERIFICATION_REQUIRED: false } }));
vi.mock('@/infra/email', () => ({ emailSender: () => ({ send: async () => {} }) }));

const { signIn, signOut } = await import('@/auth/actions');
const { SESSION_COOKIE, createSession, currentSession } = await import('@/auth/session');
const { requireSession } = await import('@/auth/require-session');
const { hashToken } = await import('@/auth/token');
const { hashPassword } = await import('@/auth/password');

async function destinationFrom(action: Promise<unknown>): Promise<string> {
  const error = await action.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof Redirected)) throw new Error('a ação devia redirecionar');
  return error.destination;
}

function currentCookie(): string | undefined {
  return state.cookies.get(SESSION_COOKIE);
}

describe('sign out (issue 62)', () => {
  let userId: string;
  let companyId: string;

  beforeEach(async () => {
    state.cookies.clear();
    state.dados = createMemoryData();
    userId = randomUUID();
    companyId = randomUUID();
    await state.dados.createAccount({
      userId: userId,
      companyId: companyId,
      email: 'pessoa@teste.invalid',
      name: 'Pessoa de teste',
      companyName: 'Empresa de teste',
      passwordHash: await hashPassword('senha-de-teste-longa'),
    });
    await createSession(userId, companyId);
  });

  it('deletes the session in the database, deletes the cookie and goes back to login', async () => {
    const token = currentCookie();
    expect(token).toBeDefined();
    const idHash = hashToken(token!);
    expect(await state.dados.sessions.find(idHash)).toBeDefined();

    expect(await destinationFrom(signOut())).toBe('/entrar');

    expect(await state.dados.sessions.find(idHash)).toBeUndefined();
    expect(currentCookie()).toBeUndefined();
  });

  it('refuses whoever comes back with the old cookie', async () => {
    const oldToken = currentCookie()!;
    await destinationFrom(signOut());

    // Someone who kept the cookie (another tab, a copy from the device) sends it again.
    state.cookies.set(SESSION_COOKIE, oldToken);
    expect(await currentSession()).toBeNull();
    expect(await destinationFrom(requireSession())).toBe('/entrar');
  });

  it('does not break when there is no session', async () => {
    state.cookies.clear();
    expect(await destinationFrom(signOut())).toBe('/entrar');
  });

  it('allows signing in again with email and password', async () => {
    const oldToken = currentCookie()!;
    await destinationFrom(signOut());

    const form = new FormData();
    form.set('email', 'pessoa@teste.invalid');
    form.set('senha', 'senha-de-teste-longa');
    expect(await destinationFrom(signIn({}, form))).toBe('/obras');

    const newToken = currentCookie();
    expect(newToken).toBeDefined();
    expect(newToken).not.toBe(oldToken);
    const session = await requireSession();
    expect(session).toMatchObject({ userId, companyId });
  });
});
