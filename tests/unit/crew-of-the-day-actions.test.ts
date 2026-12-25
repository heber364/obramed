// Ações do #73 com o adaptador em memória: salvar o dia com "Quem veio hoje"
// e cadastrar pessoa na equipe. Sem banco e sem Next rodando.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dados } from '@/domain/repositories';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';
import { todayInSaoPaulo } from '@/lib/dates';

/** AAAA-MM-DD do dia anterior, em UTC (a data não tem hora). */
const diaAnterior = (data: string) =>
  new Date(Date.parse(`${data}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const estado = vi.hoisted(() => ({
  dados: undefined as unknown as Dados,
  sessao: undefined as unknown as { empresaId: string; usuarioId: string },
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
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/auth/require-session', () => ({ requireSession: async () => estado.sessao }));
vi.mock('@/infra/data', () => ({ dados: () => estado.dados }));

const { salvarDia } = await import('@/app/(app)/obras/[id]/diario/actions');
const { salvarPessoa } = await import('@/app/(app)/obras/[id]/equipe/actions');

async function destinoDe(acao: Promise<unknown>): Promise<string> {
  const erro = await acao.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(erro instanceof Redirecionou)) throw new Error(`a ação devia redirecionar: ${JSON.stringify(erro)}`);
  return erro.destino;
}

function formulario(campos: Record<string, string | string[]>): FormData {
  const form = new FormData();
  for (const [nome, valor] of Object.entries(campos))
    for (const v of Array.isArray(valor) ? valor : [valor]) form.append(nome, v);
  return form;
}

let obraId: string;

beforeEach(async () => {
  estado.dados = criarDadosEmMemoria();
  estado.sessao = { empresaId: randomUUID(), usuarioId: randomUUID() };
  await estado.dados.criarConta({
    ...estado.sessao,
    email: 'pessoa@teste.invalid',
    nome: 'Pessoa de teste',
    senhaHash: 'hash-de-teste',
    nomeEmpresa: 'Empresa de teste',
  });
  obraId = (await estado.dados.naEmpresa(estado.sessao, (r) => r.obras.criar({ nome: 'Casa Teste' }))).id;
});

describe('salvar o dia com "Quem veio hoje" (#73)', () => {
  it('grava quem veio e a equipe vira marcados + avulsos', async () => {
    const [ze, ana] = await estado.dados.naEmpresa(estado.sessao, async (r) => [
      await r.equipe.criar({ nome: 'Zé', funcao: 'Pedreiro' }),
      await r.equipe.criar({ nome: 'Ana', funcao: 'Servente' }),
    ]);
    const hoje = todayInSaoPaulo();
    const destino = await destinoDe(
      salvarDia(
        {},
        formulario({
          obraId,
          data: hoje,
          clima: 'sol',
          equipe: '999',
          servicos: 'Alvenaria',
          quem_veio: '1',
          veio: [ze!.id, ana!.id],
          avulsos: '1',
        }),
      ),
    );
    expect(destino).toBe(`/obras/${obraId}/diario?registrado=${hoje}`);
    const { registro, presencas } = await estado.dados.naEmpresa(estado.sessao, async (r) => {
      const registro = await r.diario.buscarPorData(obraId, hoje);
      return { registro, presencas: await r.equipe.presencasDoRegistro(registro!.id) };
    });
    expect(registro?.equipe).toBe(3);
    expect(presencas.map((p) => p.funcao)).toEqual(['Servente', 'Pedreiro']);
  });

  it('quem saiu da equipe enquanto a tela estava aberta não entra no dia', async () => {
    const ze = await estado.dados.naEmpresa(estado.sessao, async (r) => {
      const p = await r.equipe.criar({ nome: 'Zé', funcao: 'Pedreiro' });
      await r.equipe.arquivar(p.id);
      return p;
    });
    const resposta = await salvarDia(
      {},
      formulario({
        obraId,
        data: todayInSaoPaulo(),
        clima: 'sol',
        equipe: '1',
        servicos: 'Alvenaria',
        quem_veio: '1',
        veio: ze.id,
        avulsos: '0',
      }),
    );
    expect(resposta.erros?.equipe).toMatch(/equipe mudou/);
  });

  it('sem o "Quem veio hoje", o número digitado continua valendo', async () => {
    const hoje = todayInSaoPaulo();
    await destinoDe(
      salvarDia({}, formulario({ obraId, data: hoje, clima: 'sol', equipe: '4', servicos: 'Alvenaria' })),
    );
    const registro = await estado.dados.naEmpresa(estado.sessao, (r) => r.diario.buscarPorData(obraId, hoje));
    expect(registro?.equipe).toBe(4);
  });
});

describe('cadastrar pessoa na equipe (#73)', () => {
  it('salva e volta para a lista; o endereço não leva o nome', async () => {
    const destino = await destinoDe(
      salvarPessoa({}, formulario({ obraId, nome: 'Zé Carlos', funcao: 'Pedreiro', de: 'hoje' })),
    );
    expect(destino).toBe(`/obras/${obraId}/equipe?de=hoje&salva=1`);
    expect(destino).not.toMatch(/Z[ée]/);
    const lista = await estado.dados.naEmpresa(estado.sessao, (r) => r.equipe.listar());
    expect(lista).toMatchObject([{ nome: 'Zé Carlos', funcao: 'Pedreiro' }]);
  });

  it('"Salvar e adicionar outra" volta para a folha nova; "Outra" usa "Qual função?"', async () => {
    const destino = await destinoDe(
      salvarPessoa(
        {},
        formulario({ obraId, nome: 'Tião', funcao: 'outra', funcao_outra: 'Gesseiro', depois: 'outra' }),
      ),
    );
    expect(destino).toBe(`/obras/${obraId}/equipe/nova?outra=1`);
    const lista = await estado.dados.naEmpresa(estado.sessao, (r) => r.equipe.listar());
    expect(lista).toMatchObject([{ nome: 'Tião', funcao: 'Gesseiro' }]);
  });

  it('sem nome, avisa "Falta o nome." e não salva', async () => {
    expect(await salvarPessoa({}, formulario({ obraId, nome: '  ', funcao: 'Pedreiro' }))).toEqual({
      erro: 'Falta o nome.',
      erros: { nome: 'Escreva o nome.' },
    });
    expect(await estado.dados.naEmpresa(estado.sessao, (r) => r.equipe.listar())).toEqual([]);
  });
});

describe('salvar o dia com as fotos do formulário (#72)', () => {
  const arquivo = (dataDoDiario: string) => ({
    obraId,
    chave: `f/${randomUUID()}`,
    chaveMiniatura: `f/${randomUUID()}-m`,
    tipo: 'image/jpeg' as const,
    tipoMiniatura: 'image/jpeg' as const,
    tamanho: 3000,
    tamanhoMiniatura: 200,
    largura: 2048,
    altura: 1536,
    dataDoDiario,
  });

  it('as fotos mostradas vão para o dia salvo, também com a data trocada', async () => {
    const hoje = todayInSaoPaulo();
    const ontem = diaAnterior(hoje);
    const foto = await estado.dados.naEmpresa(estado.sessao, (r) => r.arquivos.criar(arquivo(hoje)));
    await destinoDe(
      salvarDia(
        {},
        formulario({ obraId, data: ontem, clima: 'sol', equipe: '2', servicos: 'Reboco', foto: foto!.id }),
      ),
    );
    const lida = await estado.dados.naEmpresa(estado.sessao, (r) => r.arquivos.buscar(foto!.id));
    expect(lida?.dataDoDiario).toBe(ontem);
  });

  it('id que não é de foto não impede salvar o dia', async () => {
    const hoje = todayInSaoPaulo();
    const destino = await destinoDe(
      salvarDia(
        {},
        formulario({ obraId, data: hoje, clima: 'sol', equipe: '2', servicos: 'Reboco', foto: randomUUID() }),
      ),
    );
    expect(destino).toBe(`/obras/${obraId}/diario?registrado=${hoje}`);
  });
});
