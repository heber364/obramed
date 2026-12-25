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
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';

// Regras da equipe da conta e de "Quem veio hoje" (#73).

const HOJE = '2026-12-16';

async function cenario() {
  const d = criarDadosEmMemoria();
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
  const obra = await d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa Teste' }));
  const naEmpresa = <T>(fn: Parameters<typeof d.forCompany<T>>[1]) => d.forCompany(ctx, fn);
  return { d, ctx, obra, naEmpresa };
}

const dia = (obraId: string, data = HOJE, equipe = 4): NewDiaryEntry => ({
  projectId: obraId,
  date: data,
  weather: 'sol',
  crewSize: equipe,
  services: 'Alvenaria do muro dos fundos',
});

async function pessoa(c: Awaited<ReturnType<typeof cenario>>, nome: string, funcao: string) {
  const r = await c.naEmpresa((repos) => addCrewMember(repos, { name: nome, jobTitle: funcao }));
  if (r.status !== 'salva') throw new Error(r.status);
  return r.member;
}

describe('cadastro da equipe (#73)', () => {
  it('chips de função na ordem do design', () => {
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

  it('limpa espaços e recusa nome ou função vazios ou longos', () => {
    expect(cleanMember({ name: ' Zé Carlos ', jobTitle: ' Pedreiro' })).toEqual({
      name: 'Zé Carlos',
      jobTitle: 'Pedreiro',
    });
    expect(cleanMember({ name: '  ', jobTitle: 'Pedreiro' })).toBeNull();
    expect(cleanMember({ name: 'Ana', jobTitle: '' })).toBeNull();
    expect(cleanMember({ name: 'a'.repeat(81), jobTitle: 'Pedreiro' })).toBeNull();
    expect(cleanMember({ name: 'Ana', jobTitle: 'f'.repeat(61) })).toBeNull();
  });

  it('cadastra, edita e tira da equipe', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé Carlos', 'Pedreiro');
    expect(
      await c.naEmpresa((r) => editCrewMember(r, ze.id, { name: 'Zé', jobTitle: 'Mestre de obras' })),
    ).toMatchObject({ status: 'salva', member: { name: 'Zé', jobTitle: 'Mestre de obras' } });
    expect(await c.naEmpresa((r) => editCrewMember(r, ze.id, { name: '', jobTitle: 'X' }))).toEqual({
      status: 'invalida',
    });
    expect(await c.naEmpresa((r) => removeCrewMember(r, ze.id))).toBe(true);
    expect(await c.naEmpresa((r) => r.crew.list())).toEqual([]);
    expect(await c.naEmpresa((r) => editCrewMember(r, ze.id, { name: 'Zé', jobTitle: 'Pedreiro' }))).toEqual({
      status: 'sem_pessoa',
    });
    expect(await c.naEmpresa((r) => removeCrewMember(r, ze.id))).toBe(false);
    expect(await c.naEmpresa((r) => restoreCrewMember(r, ze.id))).toBe('voltou');
    expect(await c.naEmpresa((r) => restoreCrewMember(r, ze.id))).toBe('sem_pessoa');
  });

  it(`a equipe vai até ${CREW_MEMBERS_MAX} pessoas na equipe`, async () => {
    const c = await cenario();
    await c.naEmpresa(async (r) => {
      for (let i = 0; i < CREW_MEMBERS_MAX; i++) await r.crew.create({ name: `P${i}`, jobTitle: 'Servente' });
    });
    expect(await c.naEmpresa((r) => addCrewMember(r, { name: 'Mais um', jobTitle: 'Servente' }))).toEqual({
      status: 'equipe_cheia',
    });
    const fora = await c.naEmpresa(async (r) => {
      const [primeira] = await r.crew.list();
      await r.crew.archive(primeira!.id);
      await r.crew.create({ name: 'Entrou no lugar', jobTitle: 'Servente' });
      return primeira!;
    });
    expect(await c.naEmpresa((r) => restoreCrewMember(r, fora.id))).toBe('equipe_cheia');
  });
});

describe('quem veio no dia (#73)', () => {
  it('sem ninguém marcado, o número que já existe vira todo "outros sem cadastro"', async () => {
    const c = await cenario();
    await c.naEmpresa((r) => createDiaryEntry(r, dia(c.obra.id), HOJE));
    expect(await c.naEmpresa((r) => attendanceOfDay(r, c.obra.id, HOJE))).toEqual({
      members: [],
      unregistered: 4,
    });
    expect(await c.naEmpresa((r) => attendanceOfDay(r, c.obra.id, '2026-12-01'))).toBeUndefined();
  });

  it('marcados mais avulsos viram o número da equipe', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    const ana = await pessoa(c, 'Ana', 'Servente');
    await c.naEmpresa((r) => createDiaryEntry(r, dia(c.obra.id), HOJE));
    expect(
      await c.naEmpresa((r) =>
        saveAttendance(r, c.obra.id, HOJE, { memberIds: [ze.id, ana.id, ze.id], unregistered: 1 }),
      ),
    ).toBe('salva');
    expect((await c.naEmpresa((r) => entryOfActiveProject(r, c.obra.id, HOJE)))?.crewSize).toBe(3);
    expect(await c.naEmpresa((r) => attendanceOfDay(r, c.obra.id, HOJE))).toEqual({
      members: [
        { memberId: ana.id, jobTitle: 'Servente' },
        { memberId: ze.id, jobTitle: 'Pedreiro' },
      ],
      unregistered: 1,
    });
  });

  it('trocar a função ou tirar da equipe não muda o dia antigo', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    await c.naEmpresa((r) => createDiaryEntry(r, dia(c.obra.id, '2026-12-15'), HOJE));
    await c.naEmpresa((r) =>
      saveAttendance(r, c.obra.id, '2026-12-15', { memberIds: [ze.id], unregistered: 0 }),
    );
    await c.naEmpresa((r) => editCrewMember(r, ze.id, { name: 'Zé', jobTitle: 'Mestre de obras' }));
    await c.naEmpresa((r) => removeCrewMember(r, ze.id));
    expect((await c.naEmpresa((r) => attendanceOfDay(r, c.obra.id, '2026-12-15')))?.members).toEqual([
      { memberId: ze.id, jobTitle: 'Pedreiro' },
    ]);
    // Editar o dia antigo mantém quem já estava, mesmo tirado da equipe.
    expect(
      await c.naEmpresa((r) =>
        saveAttendance(r, c.obra.id, '2026-12-15', { memberIds: [ze.id], unregistered: 2 }),
      ),
    ).toBe('salva');
    // Mas quem foi tirado não entra num dia novo.
    await c.naEmpresa((r) => createDiaryEntry(r, dia(c.obra.id), HOJE));
    expect(
      await c.naEmpresa((r) => saveAttendance(r, c.obra.id, HOJE, { memberIds: [ze.id], unregistered: 0 })),
    ).toBe('lista_invalida');
  });

  it('pessoa que não é da empresa, avulsos inválidos, dia sem registro ou obra arquivada não salvam', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    expect(
      await c.naEmpresa((r) => saveAttendance(r, c.obra.id, HOJE, { memberIds: [ze.id], unregistered: 0 })),
    ).toBe('sem_registro');
    await c.naEmpresa((r) => createDiaryEntry(r, dia(c.obra.id), HOJE));
    for (const quem of [
      { memberIds: [randomUUID()], unregistered: 0 },
      { memberIds: [], unregistered: -1 },
      { memberIds: [], unregistered: 1.5 },
      { memberIds: [ze.id], unregistered: 999 },
    ])
      expect(await c.naEmpresa((r) => saveAttendance(r, c.obra.id, HOJE, quem))).toBe('lista_invalida');
    expect((await c.naEmpresa((r) => entryOfActiveProject(r, c.obra.id, HOJE)))?.crewSize).toBe(4);
    await c.naEmpresa((r) => r.projects.archive(c.obra.id));
    expect(
      await c.naEmpresa((r) => saveAttendance(r, c.obra.id, HOJE, { memberIds: [], unregistered: 1 })),
    ).toBe('sem_registro');
  });

  it('"Mesma equipe de ontem" pega o último dia com alguém marcado, só quem ainda está na equipe', async () => {
    const c = await cenario();
    const ze = await pessoa(c, 'Zé', 'Pedreiro');
    const ana = await pessoa(c, 'Ana', 'Servente');
    const bia = await pessoa(c, 'Bia', 'Pintor');
    for (const data of ['2026-12-12', '2026-12-14', '2026-12-15'])
      await c.naEmpresa((r) => createDiaryEntry(r, dia(c.obra.id, data), HOJE));
    await c.naEmpresa((r) =>
      saveAttendance(r, c.obra.id, '2026-12-12', { memberIds: [bia.id], unregistered: 0 }),
    );
    await c.naEmpresa((r) =>
      saveAttendance(r, c.obra.id, '2026-12-14', { memberIds: [ze.id, ana.id], unregistered: 3 }),
    );
    await c.naEmpresa((r) => removeCrewMember(r, ana.id));
    // O dia 15 só tem o número, então hoje repete o dia 14, sem a Ana.
    expect(await c.naEmpresa((r) => crewToRepeat(r, c.obra.id, HOJE))).toEqual([ze.id]);
    expect(await c.naEmpresa((r) => crewToRepeat(r, c.obra.id, '2026-12-12'))).toEqual([]);
  });
});
