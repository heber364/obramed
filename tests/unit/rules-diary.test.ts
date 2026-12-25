import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NewDiaryEntry } from '@/domain/entities';
import {
  WEATHERS,
  DAYS_PER_PAGE,
  editDiaryEntry,
  isWeather,
  timeline,
  createDiaryEntry,
  entryOfActiveProject,
  weatherLabel,
  crewText,
} from '@/domain/rules/diary';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

const HOJE = '2026-12-16';

async function conta(d: ReturnType<typeof criarDadosEmMemoria>) {
  const userId = randomUUID();
  const companyId = randomUUID();
  await d.createAccount({
    userId: userId,
    companyId: companyId,
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  });
  return { companyId, userId };
}

async function empresaComObra() {
  const d = criarDadosEmMemoria();
  const ctx = await conta(d);
  const obra = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa Teste' }));
  return { d, ctx, obra };
}

const dia = (obraId: string, data = HOJE): NewDiaryEntry => ({
  projectId: obraId,
  date: data,
  weather: 'nublado',
  crewSize: 4,
  services: 'Alvenaria do muro dos fundos',
});

describe('regras do diário', () => {
  it('climas na ordem dos botões, com nome', () => {
    expect(WEATHERS.map((c) => c.label)).toEqual(['Sol', 'Nublado', 'Chuva', 'Chuva forte']);
    expect(isWeather('chuva_forte')).toBe(true);
    expect(isWeather('neve')).toBe(false);
    expect(weatherLabel('chuva_forte')).toBe('Chuva forte');
  });

  it('equipe em texto', () => {
    expect(crewText(0)).toBe('Ninguém');
    expect(crewText(1)).toBe('1 pessoa');
    expect(crewText(12)).toBe('12 pessoas');
  });

  it('registra hoje e ontem, mas não amanhã', async () => {
    const { d, ctx, obra } = await empresaComObra();
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id), HOJE))).toMatchObject({
      status: 'salvo',
      entry: { date: HOJE, weather: 'nublado' },
    });
    expect(
      await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id, '2026-12-15'), HOJE)),
    ).toMatchObject({ status: 'salvo' });
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id, '2026-12-17'), HOJE))).toEqual({
      status: 'data_futura',
    });
  });

  it('segundo registro no mesmo dia volta dia já registrado', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id), HOJE));
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id), HOJE))).toEqual({
      status: 'dia_ja_registrado',
    });
  });

  it('não registra em obra arquivada, de outra empresa ou que não existe', async () => {
    const { d, ctx, obra } = await empresaComObra();
    const outra = await conta(d);
    const obraDaOutra = await d.forCompany(outra, (r) => r.projects.create({ name: 'Obra da outra' }));
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obraDaOutra.id), HOJE))).toEqual({
      status: 'sem_obra',
    });
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(randomUUID()), HOJE))).toEqual({
      status: 'sem_obra',
    });
    await d.forCompany(ctx, (r) => r.projects.archive(obra.id));
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id), HOJE))).toEqual({
      status: 'sem_obra',
    });
  });

  it('edita o dia pela data, inclusive trocando a data', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id, '2026-12-14'), HOJE));
    const editado = await d.forCompany(ctx, (r) =>
      editDiaryEntry(r, obra.id, '2026-12-14', { date: '2026-12-13', crewSize: 7 }, HOJE),
    );
    expect(editado).toMatchObject({ status: 'salvo', entry: { date: '2026-12-13', crewSize: 7 } });
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, obra.id, '2026-12-14'))).toBeUndefined();
  });

  it('editar para uma data com registro ou no futuro não muda nada', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id, '2026-12-14'), HOJE));
    await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id, '2026-12-15'), HOJE));
    expect(
      await d.forCompany(ctx, (r) => editDiaryEntry(r, obra.id, '2026-12-15', { date: '2026-12-14' }, HOJE)),
    ).toEqual({ status: 'dia_ja_registrado' });
    expect(
      await d.forCompany(ctx, (r) => editDiaryEntry(r, obra.id, '2026-12-15', { date: '2026-12-20' }, HOJE)),
    ).toEqual({ status: 'data_futura' });
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, obra.id, '2026-12-15'))).toMatchObject({
      crewSize: 4,
    });
  });

  it('editar dia sem registro ou de obra arquivada volta sem_obra', async () => {
    const { d, ctx, obra } = await empresaComObra();
    expect(
      await d.forCompany(ctx, (r) => editDiaryEntry(r, obra.id, '2026-12-10', { crewSize: 1 }, HOJE)),
    ).toEqual({ status: 'sem_obra' });
    await d.forCompany(ctx, (r) => createDiaryEntry(r, dia(obra.id), HOJE));
    await d.forCompany(ctx, (r) => r.projects.archive(obra.id));
    expect(await d.forCompany(ctx, (r) => editDiaryEntry(r, obra.id, HOJE, { crewSize: 1 }, HOJE))).toEqual({
      status: 'sem_obra',
    });
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, obra.id, HOJE))).toBeUndefined();
  });

  it('linha do tempo em páginas de 20, do mais novo para o mais antigo', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.forCompany(ctx, async (r) => {
      for (let i = 1; i <= 25; i++)
        await createDiaryEntry(r, dia(obra.id, `2026-11-${String(i).padStart(2, '0')}`), HOJE);
    });
    const primeira = await d.forCompany(ctx, (r) => timeline(r, obra.id));
    expect(primeira?.entries).toHaveLength(DAYS_PER_PAGE);
    expect(primeira?.entries[0]?.date).toBe('2026-11-25');
    expect(primeira?.nextBefore).toBe('2026-11-06');
    const segunda = await d.forCompany(ctx, (r) => timeline(r, obra.id, primeira?.nextBefore));
    expect(segunda?.entries.map((x) => x.date)).toEqual([
      '2026-11-05',
      '2026-11-04',
      '2026-11-03',
      '2026-11-02',
      '2026-11-01',
    ]);
    expect(segunda?.nextBefore).toBeUndefined();
  });

  it('linha do tempo com exatamente 20 dias não pede outra página', async () => {
    const { d, ctx, obra } = await empresaComObra();
    await d.forCompany(ctx, async (r) => {
      for (let i = 1; i <= 20; i++)
        await createDiaryEntry(r, dia(obra.id, `2026-11-${String(i).padStart(2, '0')}`), HOJE);
    });
    const pagina = await d.forCompany(ctx, (r) => timeline(r, obra.id));
    expect(pagina?.entries).toHaveLength(20);
    expect(pagina?.nextBefore).toBeUndefined();
  });

  it('linha do tempo vazia, e undefined para obra arquivada', async () => {
    const { d, ctx, obra } = await empresaComObra();
    expect(await d.forCompany(ctx, (r) => timeline(r, obra.id))).toEqual({
      entries: [],
      nextBefore: undefined,
    });
    await d.forCompany(ctx, (r) => r.projects.archive(obra.id));
    expect(await d.forCompany(ctx, (r) => timeline(r, obra.id))).toBeUndefined();
  });
});
