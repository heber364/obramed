import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NewDiaryEntry } from '@/domain/entities';
import { createDiaryEntry, entryOfActiveProject } from '@/domain/rules/diary';
import {
  addCrewMember,
  editCrewMember,
  crewToRepeat,
  SUGGESTED_JOB_TITLES,
  cleanMember,
  CREW_MEMBERS_MAX,
  attendanceOfDay,
  saveAttendance,
  restoreCrewMember,
  removeCrewMember,
} from '@/domain/rules/crew';
import { createMemoryData } from '@/infra/memory/memory-data';

// Rules of the account crew and "Who came today" (issue 73).

const TODAY = '2026-12-16';

async function scenario() {
  const d = createMemoryData();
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
  const ctx = { companyId, userId };
  const project = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa Teste' }));
  const forCompany = <T>(fn: Parameters<typeof d.forCompany<T>>[1]) => d.forCompany(ctx, fn);
  return { d, ctx, project, forCompany };
}

const day = (projectId: string, data = TODAY, crew = 4): NewDiaryEntry => ({
  projectId: projectId,
  date: data,
  weather: 'sol',
  crewSize: crew,
  services: 'Alvenaria do muro dos fundos',
});

async function person(c: Awaited<ReturnType<typeof scenario>>, name: string, role: string) {
  const r = await c.forCompany((repos) => addCrewMember(repos, { name: name, jobTitle: role }));
  if (r.status !== 'salva') throw new Error(r.status);
  return r.member;
}

describe('crew registration (issue 73)', () => {
  it('role chips in the design order', () => {
    expect(SUGGESTED_JOB_TITLES).toEqual([
      'Mestre de obras',
      'Pedreiro',
      'Servente',
      'Eletricista',
      'Encanador',
      'Carpinteiro',
      'Armador',
      'Pintor',
    ]);
  });

  it('trims spaces and refuses an empty or long name or role', () => {
    expect(cleanMember({ name: ' Zé Carlos ', jobTitle: ' Pedreiro' })).toEqual({
      name: 'Zé Carlos',
      jobTitle: 'Pedreiro',
    });
    expect(cleanMember({ name: '  ', jobTitle: 'Pedreiro' })).toBeNull();
    expect(cleanMember({ name: 'Ana', jobTitle: '' })).toBeNull();
    expect(cleanMember({ name: 'a'.repeat(81), jobTitle: 'Pedreiro' })).toBeNull();
    expect(cleanMember({ name: 'Ana', jobTitle: 'f'.repeat(61) })).toBeNull();
  });

  it('registers, edits and removes from the crew', async () => {
    const c = await scenario();
    const ze = await person(c, 'Zé Carlos', 'Pedreiro');
    expect(
      await c.forCompany((r) => editCrewMember(r, ze.id, { name: 'Zé', jobTitle: 'Mestre de obras' })),
    ).toMatchObject({ status: 'salva', member: { name: 'Zé', jobTitle: 'Mestre de obras' } });
    expect(await c.forCompany((r) => editCrewMember(r, ze.id, { name: '', jobTitle: 'X' }))).toEqual({
      status: 'invalida',
    });
    expect(await c.forCompany((r) => removeCrewMember(r, ze.id))).toBe(true);
    expect(await c.forCompany((r) => r.crew.list())).toEqual([]);
    expect(await c.forCompany((r) => editCrewMember(r, ze.id, { name: 'Zé', jobTitle: 'Pedreiro' }))).toEqual(
      {
        status: 'sem_pessoa',
      },
    );
    expect(await c.forCompany((r) => removeCrewMember(r, ze.id))).toBe(false);
    expect(await c.forCompany((r) => restoreCrewMember(r, ze.id))).toBe('voltou');
    expect(await c.forCompany((r) => restoreCrewMember(r, ze.id))).toBe('sem_pessoa');
  });

  it(`the crew goes up to ${CREW_MEMBERS_MAX} people`, async () => {
    const c = await scenario();
    await c.forCompany(async (r) => {
      for (let i = 0; i < CREW_MEMBERS_MAX; i++) await r.crew.create({ name: `P${i}`, jobTitle: 'Servente' });
    });
    expect(await c.forCompany((r) => addCrewMember(r, { name: 'Mais um', jobTitle: 'Servente' }))).toEqual({
      status: 'equipe_cheia',
    });
    const outsideValue = await c.forCompany(async (r) => {
      const [first] = await r.crew.list();
      await r.crew.archive(first!.id);
      await r.crew.create({ name: 'Entrou no lugar', jobTitle: 'Servente' });
      return first!;
    });
    expect(await c.forCompany((r) => restoreCrewMember(r, outsideValue.id))).toBe('equipe_cheia');
  });
});

describe('who came on the day (issue 73)', () => {
  it('with nobody marked, the number that already exists becomes all "others unregistered"', async () => {
    const c = await scenario();
    await c.forCompany((r) => createDiaryEntry(r, day(c.project.id), TODAY));
    expect(await c.forCompany((r) => attendanceOfDay(r, c.project.id, TODAY))).toEqual({
      members: [],
      unregistered: 4,
    });
    expect(await c.forCompany((r) => attendanceOfDay(r, c.project.id, '2026-12-01'))).toBeUndefined();
  });

  it('marked plus loose ones become the crew number', async () => {
    const c = await scenario();
    const ze = await person(c, 'Zé', 'Pedreiro');
    const ana = await person(c, 'Ana', 'Servente');
    await c.forCompany((r) => createDiaryEntry(r, day(c.project.id), TODAY));
    expect(
      await c.forCompany((r) =>
        saveAttendance(r, c.project.id, TODAY, { memberIds: [ze.id, ana.id, ze.id], unregistered: 1 }),
      ),
    ).toBe('salva');
    expect((await c.forCompany((r) => entryOfActiveProject(r, c.project.id, TODAY)))?.crewSize).toBe(3);
    expect(await c.forCompany((r) => attendanceOfDay(r, c.project.id, TODAY))).toEqual({
      members: [
        { memberId: ana.id, jobTitle: 'Servente' },
        { memberId: ze.id, jobTitle: 'Pedreiro' },
      ],
      unregistered: 1,
    });
  });

  it('changing the role or removing from the crew does not change the old day', async () => {
    const c = await scenario();
    const ze = await person(c, 'Zé', 'Pedreiro');
    await c.forCompany((r) => createDiaryEntry(r, day(c.project.id, '2026-12-15'), TODAY));
    await c.forCompany((r) =>
      saveAttendance(r, c.project.id, '2026-12-15', { memberIds: [ze.id], unregistered: 0 }),
    );
    await c.forCompany((r) => editCrewMember(r, ze.id, { name: 'Zé', jobTitle: 'Mestre de obras' }));
    await c.forCompany((r) => removeCrewMember(r, ze.id));
    expect((await c.forCompany((r) => attendanceOfDay(r, c.project.id, '2026-12-15')))?.members).toEqual([
      { memberId: ze.id, jobTitle: 'Pedreiro' },
    ]);
    // Editing the old day keeps who was already there, even if removed from the crew.
    expect(
      await c.forCompany((r) =>
        saveAttendance(r, c.project.id, '2026-12-15', { memberIds: [ze.id], unregistered: 2 }),
      ),
    ).toBe('salva');
    // But whoever was removed does not enter a new day.
    await c.forCompany((r) => createDiaryEntry(r, day(c.project.id), TODAY));
    expect(
      await c.forCompany((r) =>
        saveAttendance(r, c.project.id, TODAY, { memberIds: [ze.id], unregistered: 0 }),
      ),
    ).toBe('lista_invalida');
  });

  it('a person who is not in the company, invalid loose ones, a day with no entry or an archived project do not save', async () => {
    const c = await scenario();
    const ze = await person(c, 'Zé', 'Pedreiro');
    expect(
      await c.forCompany((r) =>
        saveAttendance(r, c.project.id, TODAY, { memberIds: [ze.id], unregistered: 0 }),
      ),
    ).toBe('sem_registro');
    await c.forCompany((r) => createDiaryEntry(r, day(c.project.id), TODAY));
    for (const who of [
      { memberIds: [randomUUID()], unregistered: 0 },
      { memberIds: [], unregistered: -1 },
      { memberIds: [], unregistered: 1.5 },
      { memberIds: [ze.id], unregistered: 999 },
    ])
      expect(await c.forCompany((r) => saveAttendance(r, c.project.id, TODAY, who))).toBe('lista_invalida');
    expect((await c.forCompany((r) => entryOfActiveProject(r, c.project.id, TODAY)))?.crewSize).toBe(4);
    await c.forCompany((r) => r.projects.archive(c.project.id));
    expect(
      await c.forCompany((r) => saveAttendance(r, c.project.id, TODAY, { memberIds: [], unregistered: 1 })),
    ).toBe('sem_registro');
  });

  it('"Mesma equipe de ontem" takes the last day with someone marked, only whoever is still in the crew', async () => {
    const c = await scenario();
    const ze = await person(c, 'Zé', 'Pedreiro');
    const ana = await person(c, 'Ana', 'Servente');
    const bia = await person(c, 'Bia', 'Pintor');
    for (const data of ['2026-12-12', '2026-12-14', '2026-12-15'])
      await c.forCompany((r) => createDiaryEntry(r, day(c.project.id, data), TODAY));
    await c.forCompany((r) =>
      saveAttendance(r, c.project.id, '2026-12-12', { memberIds: [bia.id], unregistered: 0 }),
    );
    await c.forCompany((r) =>
      saveAttendance(r, c.project.id, '2026-12-14', { memberIds: [ze.id, ana.id], unregistered: 3 }),
    );
    await c.forCompany((r) => removeCrewMember(r, ana.id));
    // Day 15 only has the number, so today repeats day 14, without Ana.
    expect(await c.forCompany((r) => crewToRepeat(r, c.project.id, TODAY))).toEqual([ze.id]);
    expect(await c.forCompany((r) => crewToRepeat(r, c.project.id, '2026-12-12'))).toEqual([]);
  });
});
