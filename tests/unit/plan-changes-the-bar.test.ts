// Issue 128: the project bar lives in the layout and is not redone when switching tabs.
// When the plan changes, the actions tell Next to redo the project screens,
// and Launch shows the new state without the person reloading by hand.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Data } from '@/domain/repositories';
import { createMemoryData } from '@/infra/memory/memory-data';

const state = vi.hoisted(() => ({
  dados: undefined as unknown as Data,
  sessao: undefined as unknown as { companyId: string; userId: string },
  revalidados: [] as [string, string | undefined][],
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
vi.mock('next/cache', () => ({
  revalidatePath: (path: string, type?: string) => state.revalidados.push([path, type]),
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/auth/require-session', () => ({ requireSession: async () => state.sessao }));
vi.mock('@/infra/data', () => ({ data: () => state.dados }));
vi.mock('@/infra/billing', () => ({ billingGateway: () => undefined }));

const { cancelProAction, startPixTrial } = await import('@/app/(app)/plano/actions');
const { companyPlan: companyPlan } = await import('@/domain/rules/projects');

async function destinationFrom(action: Promise<unknown>): Promise<string> {
  const error = await action.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof Redirected)) throw error;
  return error.destination;
}

function formElement(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, amount] of Object.entries(fields)) form.append(name, amount);
  return form;
}

const plan = () => state.dados.forCompany(state.sessao, (r) => companyPlan(r));

beforeEach(async () => {
  state.dados = createMemoryData();
  state.sessao = { companyId: randomUUID(), userId: randomUUID() };
  state.revalidados = [];
  await state.dados.createAccount({
    ...state.sessao,
    email: 'dono@teste.invalid',
    name: 'Dono de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
});

describe('changing the plan redoes the project bar', () => {
  it('starting the Pix trial', async () => {
    expect(await destinationFrom(startPixTrial(formElement({ ciclo: 'mensal' })))).toBe(
      '/obras?plano=teste-pix',
    );
    expect((await plan()).plan).toBe('pro');
    expect(state.revalidados).toContainEqual(['/obras', 'layout']);
  });

  it('cancelling the trial', async () => {
    await destinationFrom(startPixTrial(formElement({ ciclo: 'mensal' })));
    state.revalidados = [];
    expect(await destinationFrom(cancelProAction())).toBe('/plano?cancelado=1');
    expect(state.revalidados).toContainEqual(['/obras', 'layout']);
  });

  it('with no plan change, nothing is redone', async () => {
    await destinationFrom(cancelProAction());
    expect(state.revalidados).toEqual([]);
  });
});
