// Issue 211: with the flag on, sign-up and the next login of an unconfirmed account go to
// the code screen and send a code; confirming opens the app. In-memory adapter, no Next.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryData } from '@/infra/memory/memory-data';
import { createMemoryEmailSender } from '@/infra/email/memory-email';
import type { Data } from '@/domain/repositories';

const state = vi.hoisted(() => ({
  cookies: new Map<string, string>(),
  dados: undefined as unknown as Data,
  sender: undefined as unknown as { send: (m: never) => Promise<void>; sent: { text: string }[] },
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = state.cookies.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => void state.cookies.set(name, value),
    delete: (name: string) => void state.cookies.delete(name),
  }),
  headers: async () => new Headers(),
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
vi.mock('@/infra/data', () => ({ data: () => state.dados }));
vi.mock('@/lib/env', () => ({ env: { EMAIL_VERIFICATION_REQUIRED: true } }));
vi.mock('@/infra/email', () => ({ emailSender: () => state.sender }));

const { signIn, signUp } = await import('@/auth/actions');
const { confirmEmail, resendEmailCode } = await import('@/auth/email-actions');
const { requireSession } = await import('@/auth/require-session');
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

describe('email confirmation flow (issue 211)', () => {
  beforeEach(() => {
    state.cookies.clear();
    state.dados = createMemoryData();
    state.sender = createMemoryEmailSender() as unknown as typeof state.sender;
  });

  it('sign-up sends a code, blocks the app until the code is typed, then opens it', async () => {
    const signed = signUp(
      {},
      form({ nome: 'Ana', empresa: 'Construtora', email: 'ana@exemplo.invalid', senha: 'uma-senha-longa-1' }),
    );
    expect(await destinationOf(signed)).toBe('/confirmar-email');
    expect(state.sender.sent).toHaveLength(1);

    expect(await destinationOf(requireSession())).toBe('/confirmar-email');
    expect(await confirmEmail({}, form({ codigo: '12ab' }))).toEqual({
      error: 'Digite os 6 números do código.',
    });
    const wrong = codeSent() === '000000' ? '000001' : '000000';
    expect((await confirmEmail({}, form({ codigo: wrong }))).error).toContain('incorreto');
    expect(await destinationOf(requireSession())).toBe('/confirmar-email');

    expect(await destinationOf(confirmEmail({}, form({ codigo: codeSent() })))).toBe('/obras');
    await expect(requireSession()).resolves.toBeDefined();
  });

  it('the next login of an unconfirmed account sends a code and goes to the code screen', async () => {
    await state.dados.createAccount({
      userId: crypto.randomUUID(),
      companyId: crypto.randomUUID(),
      email: 'velha@exemplo.invalid',
      name: 'Velha',
      companyName: 'Empresa',
      passwordHash: await hashPassword('uma-senha-longa-1'),
    });
    const destination = await destinationOf(
      signIn({}, form({ email: 'velha@exemplo.invalid', senha: 'uma-senha-longa-1' })),
    );
    expect(destination).toBe('/confirmar-email');
    expect(state.sender.sent).toHaveLength(1);
  });

  it('asking for another code right away is refused with a wait message', async () => {
    await destinationOf(
      signUp(
        {},
        form({
          nome: 'Ana',
          empresa: 'Construtora',
          email: 'ana2@exemplo.invalid',
          senha: 'uma-senha-longa-1',
        }),
      ),
    );
    expect((await resendEmailCode()).error).toContain('Espere');
    expect(state.sender.sent).toHaveLength(1);
  });

  it('a provider failure after the session exists still goes to the code screen (no 500)', async () => {
    state.sender.send = async () => {
      throw new Error('provider down');
    };
    const signed = signUp(
      {},
      form({
        nome: 'Ana',
        empresa: 'Construtora',
        email: 'ana3@exemplo.invalid',
        senha: 'uma-senha-longa-1',
      }),
    );
    expect(await destinationOf(signed)).toBe('/confirmar-email');
  });
});
