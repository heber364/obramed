// Issue 128: a barra da obra mora no layout e não é refeita ao trocar de aba.
// Quando o plano muda, as ações avisam o Next para refazer as telas das obras,
// e o Lançar mostra o estado novo sem a pessoa recarregar à mão.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Data } from '@/domain/repositories';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

const estado = vi.hoisted(() => ({
  dados: undefined as unknown as Data,
  sessao: undefined as unknown as { companyId: string; userId: string },
  revalidados: [] as [string, string | undefined][],
}));

class Redirecionou extends Error {
  constructor(public destino: string) {
    super(`redirect ${destino}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (destino: string) => {
    throw new Redirecionou(destino);
  },
}));
vi.mock('next/cache', () => ({
  revalidatePath: (caminho: string, tipo?: string) => estado.revalidados.push([caminho, tipo]),
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/auth/require-session', () => ({ requireSession: async () => estado.sessao }));
vi.mock('@/infra/data', () => ({ dados: () => estado.dados }));
vi.mock('@/infra/billing', () => ({ gatewayDeCobranca: () => undefined }));

const { cancelarOPro, comecarOTesteComPix } = await import('@/app/(app)/plano/actions');
const { companyPlan: planoDaEmpresa } = await import('@/domain/rules/projects');

async function destinoDe(acao: Promise<unknown>): Promise<string> {
  const erro = await acao.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(erro instanceof Redirecionou)) throw erro;
  return erro.destino;
}

function formulario(campos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [nome, valor] of Object.entries(campos)) form.append(nome, valor);
  return form;
}

const plano = () => estado.dados.forCompany(estado.sessao, (r) => planoDaEmpresa(r));

beforeEach(async () => {
  estado.dados = criarDadosEmMemoria();
  estado.sessao = { companyId: randomUUID(), userId: randomUUID() };
  estado.revalidados = [];
  await estado.dados.createAccount({
    ...estado.sessao,
    email: 'dono@teste.invalid',
    name: 'Dono de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
});

describe('mudar o plano refaz a barra das obras', () => {
  it('começar o teste com Pix', async () => {
    expect(await destinoDe(comecarOTesteComPix(formulario({ ciclo: 'mensal' })))).toBe(
      '/obras?plano=teste-pix',
    );
    expect((await plano()).plan).toBe('pro');
    expect(estado.revalidados).toContainEqual(['/obras', 'layout']);
  });

  it('cancelar o teste', async () => {
    await destinoDe(comecarOTesteComPix(formulario({ ciclo: 'mensal' })));
    estado.revalidados = [];
    expect(await destinoDe(cancelarOPro())).toBe('/plano?cancelado=1');
    expect(estado.revalidados).toContainEqual(['/obras', 'layout']);
  });

  it('sem mudança de plano, nada é refeito', async () => {
    await destinoDe(cancelarOPro());
    expect(estado.revalidados).toEqual([]);
  });
});
