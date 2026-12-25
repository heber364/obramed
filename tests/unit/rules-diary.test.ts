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
import { createMemoryData } from '@/infra/memory/memory-data';

const TODAY = '2026-12-16';

async function account(d: ReturnType<typeof createMemoryData>) {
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

async function companyWithProject() {
  const d = createMemoryData();
  const ctx = await account(d);
  const project = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa Teste' }));
  return { d, ctx, project };
}

const day = (projectId: string, data = TODAY): NewDiaryEntry => ({
  projectId: projectId,
  date: data,
  weather: 'nublado',
  crewSize: 4,
  services: 'Alvenaria do muro dos fundos',
});

describe('diary rules', () => {
  it('weathers in the button order, with a name', () => {
    expect(WEATHERS.map((c) => c.label)).toEqual(['Sol', 'Nublado', 'Chuva', 'Chuva forte']);
    expect(isWeather('chuva_forte')).toBe(true);
    expect(isWeather('neve')).toBe(false);
    expect(weatherLabel('chuva_forte')).toBe('Chuva forte');
  });

  it('crew as text', () => {
    expect(crewText(0)).toBe('Ninguém');
    expect(crewText(1)).toBe('1 pessoa');
    expect(crewText(12)).toBe('12 pessoas');
  });

  it('records today and yesterday, but not tomorrow', async () => {
    const { d, ctx, project } = await companyWithProject();
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id), TODAY))).toMatchObject({
      status: 'salvo',
      entry: { date: TODAY, weather: 'nublado' },
    });
    expect(
      await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id, '2026-12-15'), TODAY)),
    ).toMatchObject({ status: 'salvo' });
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id, '2026-12-17'), TODAY))).toEqual(
      {
        status: 'data_futura',
      },
    );
  });

  it('a second entry on the same day returns day already recorded', async () => {
    const { d, ctx, project } = await companyWithProject();
    await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id), TODAY));
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id), TODAY))).toEqual({
      status: 'dia_ja_registrado',
    });
  });

  it('does not record in an archived project, of another company or one that does not exist', async () => {
    const { d, ctx, project } = await companyWithProject();
    const other = await account(d);
    const otherCompanyProject = await d.forCompany(other, (r) =>
      r.projects.create({ name: 'Obra da outra' }),
    );
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, day(otherCompanyProject.id), TODAY))).toEqual({
      status: 'sem_obra',
    });
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, day(randomUUID()), TODAY))).toEqual({
      status: 'sem_obra',
    });
    await d.forCompany(ctx, (r) => r.projects.archive(project.id));
    expect(await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id), TODAY))).toEqual({
      status: 'sem_obra',
    });
  });

  it('edits the day by date, including changing the date', async () => {
    const { d, ctx, project } = await companyWithProject();
    await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id, '2026-12-14'), TODAY));
    const edited = await d.forCompany(ctx, (r) =>
      editDiaryEntry(r, project.id, '2026-12-14', { date: '2026-12-13', crewSize: 7 }, TODAY),
    );
    expect(edited).toMatchObject({ status: 'salvo', entry: { date: '2026-12-13', crewSize: 7 } });
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, project.id, '2026-12-14'))).toBeUndefined();
  });

  it('editing to a date with an entry or in the future changes nothing', async () => {
    const { d, ctx, project } = await companyWithProject();
    await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id, '2026-12-14'), TODAY));
    await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id, '2026-12-15'), TODAY));
    expect(
      await d.forCompany(ctx, (r) =>
        editDiaryEntry(r, project.id, '2026-12-15', { date: '2026-12-14' }, TODAY),
      ),
    ).toEqual({ status: 'dia_ja_registrado' });
    expect(
      await d.forCompany(ctx, (r) =>
        editDiaryEntry(r, project.id, '2026-12-15', { date: '2026-12-20' }, TODAY),
      ),
    ).toEqual({ status: 'data_futura' });
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, project.id, '2026-12-15'))).toMatchObject({
      crewSize: 4,
    });
  });

  it('editing a day with no entry or of an archived project returns no_project', async () => {
    const { d, ctx, project } = await companyWithProject();
    expect(
      await d.forCompany(ctx, (r) => editDiaryEntry(r, project.id, '2026-12-10', { crewSize: 1 }, TODAY)),
    ).toEqual({ status: 'sem_obra' });
    await d.forCompany(ctx, (r) => createDiaryEntry(r, day(project.id), TODAY));
    await d.forCompany(ctx, (r) => r.projects.archive(project.id));
    expect(
      await d.forCompany(ctx, (r) => editDiaryEntry(r, project.id, TODAY, { crewSize: 1 }, TODAY)),
    ).toEqual({
      status: 'sem_obra',
    });
    expect(await d.forCompany(ctx, (r) => entryOfActiveProject(r, project.id, TODAY))).toBeUndefined();
  });

  it('timeline in pages of 20, from the newest to the oldest', async () => {
    const { d, ctx, project } = await companyWithProject();
    await d.forCompany(ctx, async (r) => {
      for (let i = 1; i <= 25; i++)
        await createDiaryEntry(r, day(project.id, `2026-11-${String(i).padStart(2, '0')}`), TODAY);
    });
    const first = await d.forCompany(ctx, (r) => timeline(r, project.id));
    expect(first?.entries).toHaveLength(DAYS_PER_PAGE);
    expect(first?.entries[0]?.date).toBe('2026-11-25');
    expect(first?.nextBefore).toBe('2026-11-06');
    const monday = await d.forCompany(ctx, (r) => timeline(r, project.id, first?.nextBefore));
    expect(monday?.entries.map((x) => x.date)).toEqual([
      '2026-11-05',
      '2026-11-04',
      '2026-11-03',
      '2026-11-02',
      '2026-11-01',
    ]);
    expect(monday?.nextBefore).toBeUndefined();
  });

  it('a timeline with exactly 20 days does not ask for another page', async () => {
    const { d, ctx, project } = await companyWithProject();
    await d.forCompany(ctx, async (r) => {
      for (let i = 1; i <= 20; i++)
        await createDiaryEntry(r, day(project.id, `2026-11-${String(i).padStart(2, '0')}`), TODAY);
    });
    const page = await d.forCompany(ctx, (r) => timeline(r, project.id));
    expect(page?.entries).toHaveLength(20);
    expect(page?.nextBefore).toBeUndefined();
  });

  it('empty timeline, and undefined for an archived project', async () => {
    const { d, ctx, project } = await companyWithProject();
    expect(await d.forCompany(ctx, (r) => timeline(r, project.id))).toEqual({
      entries: [],
      nextBefore: undefined,
    });
    await d.forCompany(ctx, (r) => r.projects.archive(project.id));
    expect(await d.forCompany(ctx, (r) => timeline(r, project.id))).toBeUndefined();
  });
});
