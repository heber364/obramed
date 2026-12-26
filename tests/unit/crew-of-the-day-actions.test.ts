// Actions of issue 73 with the in-memory adapter: save the day with "Who came today"
// and register a person in the crew. No database and no Next running.
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Data } from '@/domain/repositories';
import { createMemoryData } from '@/infra/memory/memory-data';
import { todayInSaoPaulo } from '@/lib/dates';

/** YYYY-MM-DD of the previous day, in UTC (the date has no time). */
const previousDay = (data: string) =>
  new Date(Date.parse(`${data}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

const state = vi.hoisted(() => ({
  dados: undefined as unknown as Data,
  sessao: undefined as unknown as { companyId: string; userId: string },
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
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/auth/require-session', () => ({ requireSession: async () => state.sessao }));
vi.mock('@/infra/data', () => ({ data: () => state.dados }));

const { saveDay: saveDay } = await import('@/app/(app)/obras/[id]/diario/actions');
const { saveMember: savePerson } = await import('@/app/(app)/obras/[id]/equipe/actions');

async function destinationFrom(action: Promise<unknown>): Promise<string> {
  const error = await action.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof Redirected)) throw new Error(`a ação devia redirecionar: ${JSON.stringify(error)}`);
  return error.destination;
}

function formElement(fields: Record<string, string | string[]>): FormData {
  const form = new FormData();
  for (const [name, amount] of Object.entries(fields))
    for (const v of Array.isArray(amount) ? amount : [amount]) form.append(name, v);
  return form;
}

let projectId: string;

beforeEach(async () => {
  state.dados = createMemoryData();
  state.sessao = { companyId: randomUUID(), userId: randomUUID() };
  await state.dados.createAccount({
    ...state.sessao,
    email: 'pessoa@teste.invalid',
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  projectId = (await state.dados.forCompany(state.sessao, (r) => r.projects.create({ name: 'Casa Teste' })))
    .id;
});

describe('save the day with "Quem veio hoje" (issue 73)', () => {
  it('saves who came and the crew becomes marked + loose ones', async () => {
    const [ze, ana] = await state.dados.forCompany(state.sessao, async (r) => [
      await r.crew.create({ name: 'Zé', jobTitle: 'Pedreiro' }),
      await r.crew.create({ name: 'Ana', jobTitle: 'Servente' }),
    ]);
    const todayValue = todayInSaoPaulo();
    const destination = await destinationFrom(
      saveDay(
        {},
        formElement({
          obraId: projectId,
          data: todayValue,
          clima: 'sol',
          equipe: '999',
          servicos: 'Alvenaria',
          quem_veio: '1',
          veio: [ze!.id, ana!.id],
          avulsos: '1',
        }),
      ),
    );
    expect(destination).toBe(`/obras/${projectId}/diario?registrado=${todayValue}`);
    const { diaryEntry, attendance } = await state.dados.forCompany(state.sessao, async (r) => {
      const diaryEntry = await r.diary.findByDate(projectId, todayValue);
      return { diaryEntry, attendance: await r.crew.attendanceForEntry(diaryEntry!.id) };
    });
    expect(diaryEntry?.crewSize).toBe(3);
    expect(attendance.map((p) => p.jobTitle)).toEqual(['Servente', 'Pedreiro']);
  });

  it('whoever left the crew while the screen was open does not enter the day', async () => {
    const ze = await state.dados.forCompany(state.sessao, async (r) => {
      const p = await r.crew.create({ name: 'Zé', jobTitle: 'Pedreiro' });
      await r.crew.archive(p.id);
      return p;
    });
    const response = await saveDay(
      {},
      formElement({
        obraId: projectId,
        data: todayInSaoPaulo(),
        clima: 'sol',
        equipe: '1',
        servicos: 'Alvenaria',
        quem_veio: '1',
        veio: ze.id,
        avulsos: '0',
      }),
    );
    expect(response.errors?.crew).toMatch(/equipe mudou/);
  });

  it('without "Quem veio hoje", the typed number still holds', async () => {
    const todayValue = todayInSaoPaulo();
    await destinationFrom(
      saveDay(
        {},
        formElement({
          obraId: projectId,
          data: todayValue,
          clima: 'sol',
          equipe: '4',
          servicos: 'Alvenaria',
        }),
      ),
    );
    const diaryEntry = await state.dados.forCompany(state.sessao, (r) =>
      r.diary.findByDate(projectId, todayValue),
    );
    expect(diaryEntry?.crewSize).toBe(4);
  });
});

describe('register a person in the crew (issue 73)', () => {
  it('saves and goes back to the list; the address does not carry the name', async () => {
    const destination = await destinationFrom(
      savePerson({}, formElement({ obraId: projectId, nome: 'Zé Carlos', funcao: 'Pedreiro', de: 'hoje' })),
    );
    expect(destination).toBe(`/obras/${projectId}/equipe?de=hoje&salva=1`);
    expect(destination).not.toMatch(/Z[ée]/);
    const list = await state.dados.forCompany(state.sessao, (r) => r.crew.list());
    expect(list).toMatchObject([{ name: 'Zé Carlos', jobTitle: 'Pedreiro' }]);
  });

  it('"Salvar e adicionar outra" goes back to the new sheet; "Outra" uses "Qual função?"', async () => {
    const destination = await destinationFrom(
      savePerson(
        {},
        formElement({
          obraId: projectId,
          nome: 'Tião',
          funcao: 'outra',
          funcao_outra: 'Gesseiro',
          depois: 'outra',
        }),
      ),
    );
    expect(destination).toBe(`/obras/${projectId}/equipe/nova?outra=1`);
    const list = await state.dados.forCompany(state.sessao, (r) => r.crew.list());
    expect(list).toMatchObject([{ name: 'Tião', jobTitle: 'Gesseiro' }]);
  });

  it('without a name, warns "Falta o nome." and does not save', async () => {
    expect(await savePerson({}, formElement({ obraId: projectId, nome: '  ', funcao: 'Pedreiro' }))).toEqual({
      error: 'Falta o nome.',
      errors: { nome: 'Escreva o nome.' },
    });
    expect(await state.dados.forCompany(state.sessao, (r) => r.crew.list())).toEqual([]);
  });
});

describe('save the day with the form photos (issue 72)', () => {
  const file = (diaryDate: string) => ({
    projectId: projectId,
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

  it('the photos shown go to the saved day, also with the date changed', async () => {
    const todayValue = todayInSaoPaulo();
    const yesterday = previousDay(todayValue);
    const photo = await state.dados.forCompany(state.sessao, (r) => r.photos.create(file(todayValue)));
    await destinationFrom(
      saveDay(
        {},
        formElement({
          obraId: projectId,
          data: yesterday,
          clima: 'sol',
          equipe: '2',
          servicos: 'Reboco',
          foto: photo!.id,
        }),
      ),
    );
    const readOne = await state.dados.forCompany(state.sessao, (r) => r.photos.find(photo!.id));
    expect(readOne?.diaryDate).toBe(yesterday);
  });

  it('an id that is not a photo does not prevent saving the day', async () => {
    const todayValue = todayInSaoPaulo();
    const destination = await destinationFrom(
      saveDay(
        {},
        formElement({
          obraId: projectId,
          data: todayValue,
          clima: 'sol',
          equipe: '2',
          servicos: 'Reboco',
          foto: randomUUID(),
        }),
      ),
    );
    expect(destination).toBe(`/obras/${projectId}/diario?registrado=${todayValue}`);
  });
});
