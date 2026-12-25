// Ações do #73 com o adaptador em memória: salvar o dia com "Quem veio hoje"
// e cadastrar pessoa na equipe. Sem banco e sem Next rodando.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Data } from '@/domain/repositories';
import { createMemoryData } from '@/infra/memory/memory-data';
import { todayInSaoPaulo } from '@/lib/dates';

/** AAAA-MM-DD do dia anterior, em UTC (a data não tem hora). */
const diaAnterior = (data: string) =>
  new Date(Date.parse(`${data}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const estado = vi.hoisted(() => ({
  dados: undefined as unknown as Data,
  sessao: undefined as unknown as { companyId: string; userId: string },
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
vi.mock('@/infra/data', () => ({ data: () => estado.dados }));

const { saveDay: salvarDia } = await import('@/app/(app)/obras/[id]/diario/actions');
const { saveMember: salvarPessoa } = await import('@/app/(app)/obras/[id]/equipe/actions');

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
  estado.dados = createMemoryData();
  estado.sessao = { companyId: randomUUID(), userId: randomUUID() };
  await estado.dados.createAccount({
    ...estado.sessao,
    email: 'pessoa@teste.invalid',
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  obraId = (await estado.dados.forCompany(estado.sessao, (r) => r.projects.create({ name: 'Casa Teste' })))
    .id;
});

describe('salvar o dia com "Quem veio hoje" (#73)', () => {
  it('grava quem veio e a equipe vira marcados + avulsos', async () => {
    const [ze, ana] = await estado.dados.forCompany(estado.sessao, async (r) => [
      await r.crew.create({ name: 'Zé', jobTitle: 'Pedreiro' }),
      await r.crew.create({ name: 'Ana', jobTitle: 'Servente' }),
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
    const { registro, presencas } = await estado.dados.forCompany(estado.sessao, async (r) => {
      const registro = await r.diary.findByDate(obraId, hoje);
      return { registro, presencas: await r.crew.attendanceForEntry(registro!.id) };
    });
    expect(registro?.crewSize).toBe(3);
    expect(presencas.map((p) => p.jobTitle)).toEqual(['Servente', 'Pedreiro']);
  });

  it('quem saiu da equipe enquanto a tela estava aberta não entra no dia', async () => {
    const ze = await estado.dados.forCompany(estado.sessao, async (r) => {
      const p = await r.crew.create({ name: 'Zé', jobTitle: 'Pedreiro' });
      await r.crew.archive(p.id);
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
    expect(resposta.errors?.crew).toMatch(/equipe mudou/);
  });

  it('sem o "Quem veio hoje", o número digitado continua valendo', async () => {
    const hoje = todayInSaoPaulo();
    await destinoDe(
      salvarDia({}, formulario({ obraId, data: hoje, clima: 'sol', equipe: '4', servicos: 'Alvenaria' })),
    );
    const registro = await estado.dados.forCompany(estado.sessao, (r) => r.diary.findByDate(obraId, hoje));
    expect(registro?.crewSize).toBe(4);
  });
});

describe('cadastrar pessoa na equipe (#73)', () => {
  it('salva e volta para a lista; o endereço não leva o nome', async () => {
    const destino = await destinoDe(
      salvarPessoa({}, formulario({ obraId, nome: 'Zé Carlos', funcao: 'Pedreiro', de: 'hoje' })),
    );
    expect(destino).toBe(`/obras/${obraId}/equipe?de=hoje&salva=1`);
    expect(destino).not.toMatch(/Z[ée]/);
    const lista = await estado.dados.forCompany(estado.sessao, (r) => r.crew.list());
    expect(lista).toMatchObject([{ name: 'Zé Carlos', jobTitle: 'Pedreiro' }]);
  });

  it('"Salvar e adicionar outra" volta para a folha nova; "Outra" usa "Qual função?"', async () => {
    const destino = await destinoDe(
      salvarPessoa(
        {},
        formulario({ obraId, nome: 'Tião', funcao: 'outra', funcao_outra: 'Gesseiro', depois: 'outra' }),
      ),
    );
    expect(destino).toBe(`/obras/${obraId}/equipe/nova?outra=1`);
    const lista = await estado.dados.forCompany(estado.sessao, (r) => r.crew.list());
    expect(lista).toMatchObject([{ name: 'Tião', jobTitle: 'Gesseiro' }]);
  });

  it('sem nome, avisa "Falta o nome." e não salva', async () => {
    expect(await salvarPessoa({}, formulario({ obraId, nome: '  ', funcao: 'Pedreiro' }))).toEqual({
      error: 'Falta o nome.',
      errors: { nome: 'Escreva o nome.' },
    });
    expect(await estado.dados.forCompany(estado.sessao, (r) => r.crew.list())).toEqual([]);
  });
});

describe('salvar o dia com as fotos do formulário (#72)', () => {
  const arquivo = (diaryDate: string) => ({
    projectId: obraId,
    key: `f/${randomUUID()}`,
    thumbnailKey: `f/${randomUUID()}-m`,
    type: 'image/jpeg' as const,
    thumbnailType: 'image/jpeg' as const,
    size: 3000,
    thumbnailSize: 200,
    width: 2048,
    height: 1536,
    diaryDate,
  });

  it('as fotos mostradas vão para o dia salvo, também com a data trocada', async () => {
    const hoje = todayInSaoPaulo();
    const ontem = diaAnterior(hoje);
    const foto = await estado.dados.forCompany(estado.sessao, (r) => r.photos.create(arquivo(hoje)));
    await destinoDe(
      salvarDia(
        {},
        formulario({ obraId, data: ontem, clima: 'sol', equipe: '2', servicos: 'Reboco', foto: foto!.id }),
      ),
    );
    const lida = await estado.dados.forCompany(estado.sessao, (r) => r.photos.find(foto!.id));
    expect(lida?.diaryDate).toBe(ontem);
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
