// Issue 212: "Esqueci minha senha". In-memory adapter, no Next.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryData } from '@/infra/memory/memory-data';
import { createMemoryEmailSender } from '@/infra/email/memory-email';
import type { Data } from '@/domain/repositories';

const state = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  data: undefined as unknown as Data,
  sender: undefined as unknown as { send: (m: never) => Promise<void>; sent: { text: string; to: string }[] },
  flag: true,
  pending: [] as Promise<unknown>[],
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = state.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => void state.cookies.set(name, value),
    delete: (arg: string | { name: string }) =>
      void state.cookies.delete(typeof arg === 'string' ? arg : arg.name),
  }),
  headers: async () => new Headers(),
}));
vi.mock('next/server', () => ({
  after: (work: () => Promise<unknown>) => void state.pending.push(work()),
}));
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
vi.mock('@/infra/data', () => ({ data: () => state.data }));
vi.mock('@/lib/env', () => ({
  env: {
    get EMAIL_VERIFICATION_REQUIRED() {
      return state.flag;
    },
  },
}));
vi.mock('@/infra/email', () => ({ emailSender: () => state.sender }));

const { askForResetCode, saveNewPassword } = await import('@/auth/password-reset-actions');
const { signIn } = await import('@/auth/actions');
const { currentSession } = await import('@/auth/session');
const { hashPassword } = await import('@/auth/password');

async function destinationOf(action: Promise<unknown>): Promise<string> {
  const error = await action.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof Redirected)) throw new Error('expected a redirect');
  return error.destination;
}

function form(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const codeSent = () => /\b(\d{6})\b/.exec(state.sender.sent.at(-1)!.text)![1]!;
const NEW_PASSWORD = 'uma-senha-nova-longa';

async function ask(email: string): Promise<string> {
  const destination = await destinationOf(askForResetCode({}, form({ email })));
  await Promise.all(state.pending.splice(0));
  return destination;
}

describe('password reset flow (issue 212)', () => {
  let userId: string;
  let companyId: string;

  beforeEach(async () => {
    state.cookies.clear();
    state.flag = true;
    state.pending = [];
    state.data = createMemoryData();
    state.sender = createMemoryEmailSender() as unknown as typeof state.sender;
    userId = crypto.randomUUID();
    companyId = crypto.randomUUID();
    await state.data.createAccount({
      userId,
      companyId,
      email: 'ana@exemplo.invalid',
      name: 'Ana',
      companyName: 'Empresa',
      passwordHash: await hashPassword('senha-antiga-1234'),
    });
  });

  it('the answer is the same with and without an account; only the real one gets an email', async () => {
    expect(await ask('ana@exemplo.invalid')).toBe('/esqueci-a-senha/codigo');
    const withAccount = state.cookies.size;
    expect(state.sender.sent).toHaveLength(1);

    state.cookies.clear();
    expect(await ask('ninguem@exemplo.invalid')).toBe('/esqueci-a-senha/codigo');
    expect(state.cookies.size).toBe(withAccount);
    expect(state.sender.sent).toHaveLength(1);
  });

  it('an invalid email is refused before anything is sent', async () => {
    const result = await askForResetCode({}, form({ email: 'sem-arroba' }));
    expect(result.error).toContain('Confira o e-mail');
    expect(state.sender.sent).toHaveLength(0);
  });

  it('the new password is saved, old sessions end, a new one starts and a notice is sent', async () => {
    const oldHash = 'sessao-antiga';
    await state.data.sessions.create({
      idHash: oldHash,
      userId,
      companyId,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await ask('ana@exemplo.invalid');
    const code = codeSent();

    expect(
      await destinationOf(
        saveNewPassword({}, form({ code: code, password: NEW_PASSWORD, confirmation: NEW_PASSWORD })),
      ),
    ).toBe('/obras');
    await Promise.all(state.pending.splice(0));

    expect(await state.data.sessions.find(oldHash)).toBeUndefined();
    expect((await currentSession())?.userId).toBe(userId);
    expect(state.sender.sent.at(-1)!.text).toContain('alterada');
    expect((await state.data.users.findById(userId))!.emailVerifiedAt).not.toBeNull();

    // The new password logs in; the old one does not.
    state.cookies.clear();
    expect(await destinationOf(signIn({}, form({ email: 'ana@exemplo.invalid', senha: NEW_PASSWORD })))).toBe(
      '/obras',
    );
    const oldLogin = await signIn({}, form({ email: 'ana@exemplo.invalid', senha: 'senha-antiga-1234' }));
    expect(oldLogin.error).toBeDefined();
  });

  it('a wrong code and an unknown email show the same message', async () => {
    await ask('ana@exemplo.invalid');
    const wrong = codeSent() === '000000' ? '000001' : '000000';
    const fields = { code: wrong, password: NEW_PASSWORD, confirmation: NEW_PASSWORD };
    const known = await saveNewPassword({}, form(fields));

    state.cookies.clear();
    await ask('ninguem@exemplo.invalid');
    const unknown = await saveNewPassword({}, form(fields));
    expect(known.error).toBe(unknown.error);
    expect(known.error).toContain('incorreto ou vencido');
  });

  it('refuses a code that is not 6 digits, a short password and two different passwords', async () => {
    await ask('ana@exemplo.invalid');
    const code = codeSent();
    const base = { code: code, password: NEW_PASSWORD, confirmation: NEW_PASSWORD };
    expect((await saveNewPassword({}, form({ ...base, code: '12ab' }))).error).toContain('6 números');
    expect(
      (await saveNewPassword({}, form({ ...base, password: 'curta', confirmation: 'curta' }))).error,
    ).toContain('10 caracteres');
    expect((await saveNewPassword({}, form({ ...base, confirmation: 'outra-senha-longa' }))).error).toContain(
      'iguais',
    );
    // The code was not spent by those mistakes.
    expect(await destinationOf(saveNewPassword({}, form(base)))).toBe('/obras');
  });

  it('without the cookie from step 1, step 2 goes back to step 1', async () => {
    expect(
      await destinationOf(
        saveNewPassword({}, form({ code: '123456', password: NEW_PASSWORD, confirmation: NEW_PASSWORD })),
      ),
    ).toBe('/esqueci-a-senha');
  });

  it('with the flag off, both steps go to the login', async () => {
    state.flag = false;
    expect(await destinationOf(askForResetCode({}, form({ email: 'ana@exemplo.invalid' })))).toBe('/entrar');
    expect(await destinationOf(saveNewPassword({}, form({})))).toBe('/entrar');
    expect(state.sender.sent).toHaveLength(0);
  });
});
