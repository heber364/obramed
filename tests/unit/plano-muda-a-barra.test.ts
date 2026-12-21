// Issue 128: a barra da obra mora no layout e não é refeita ao trocar de aba.
// Quando o plano muda, as ações avisam o Next para refazer as telas das obras,
// e o Lançar mostra o estado novo sem a pessoa recarregar à mão.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dados } from '@/dominio/repositorios';
import { criarDadosEmMemoria } from '@/infra/memoria/dados-em-memoria';

const estado = vi.hoisted(() => ({
  dados: undefined as unknown as Dados,
  sessao: undefined as unknown as { empresaId: string; usuarioId: string },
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
vi.mock('@/auth/exigir-sessao', () => ({ exigirSessao: async () => estado.sessao }));
vi.mock('@/infra/dados', () => ({ dados: () => estado.dados }));
vi.mock('@/infra/cobranca', () => ({ gatewayDeCobranca: () => undefined }));

const { cancelarOPro, comecarOTesteComPix } = await import('@/app/(app)/plano/acoes');
const { planoDaEmpresa } = await import('@/dominio/regras/obras');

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

const plano = () => estado.dados.naEmpresa(estado.sessao, (r) => planoDaEmpresa(r));

beforeEach(async () => {
  estado.dados = criarDadosEmMemoria();
  estado.sessao = { empresaId: randomUUID(), usuarioId: randomUUID() };
  estado.revalidados = [];
  await estado.dados.criarConta({
    ...estado.sessao,
    email: 'dono@teste.invalid',
    nome: 'Dono de teste',
    senhaHash: 'hash-de-teste',
    nomeEmpresa: 'Empresa de teste',
  });
});

describe('mudar o plano refaz a barra das obras', () => {
  it('começar o teste com Pix', async () => {
    expect(await destinoDe(comecarOTesteComPix(formulario({ ciclo: 'mensal' })))).toBe(
      '/obras?plano=teste-pix',
    );
    expect((await plano()).plano).toBe('pro');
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
