import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createProjectWithinLimit, companyPlan, canCreateProject } from '@/domain/rules/projects';
import { ACTIVE_PROJECTS_ON_FREE } from '@/domain/rules/plans';
import { createMemoryData } from '@/infra/memory/memory-data';

const DIA = 24 * 60 * 60 * 1000;

async function empresaDeTeste() {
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
  return { d, companyId, ctx: { companyId, userId } };
}

describe('regras de obras', () => {
  it('o Grátis permite 3 obras ativas e o Pro não tem limite', () => {
    expect(ACTIVE_PROJECTS_ON_FREE).toBe(3);
    expect(canCreateProject(2, 'free')).toBe(true);
    expect(canCreateProject(3, 'free')).toBe(false);
    expect(canCreateProject(50, 'pro')).toBe(true);
  });

  it('no Grátis cria 3 obras e barra a 4ª', async () => {
    const { d, ctx } = await empresaDeTeste();
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: nome }));
      expect(r.ok).toBe(true);
    }
    const quarta = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: 'Casa 4' }));
    expect(quarta).toMatchObject({ ok: false, reason: 'limite_do_plano' });
    expect(await d.forCompany(ctx, (r) => r.projects.countActive())).toBe(3);
  });

  it('depois de arquivar uma obra, libera criar outra', async () => {
    const { d, ctx } = await empresaDeTeste();
    const ids: string[] = [];
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: nome }));
      if (r.ok) ids.push(r.project.id);
    }
    await d.forCompany(ctx, (r) => r.projects.archive(ids[0]!));
    const outra = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: 'Outra' }));
    expect(outra.ok).toBe(true);
  });

  it('no Pro cria a 4ª obra', async () => {
    const { d, ctx, companyId } = await empresaDeTeste();
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(Date.now() + 30 * DIA),
    });
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: nome }));
      expect(r.ok).toBe(true);
    }
  });

  it('quando o Pro acaba, as obras além da 3ª ficam só para consulta', async () => {
    const { d, ctx, companyId } = await empresaDeTeste();
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(Date.now() + DIA),
    });
    const ids: string[] = [];
    for (const nome of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4', 'Casa 5']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: nome }));
      if (r.ok) ids.push(r.project.id);
    }
    expect(await d.forCompany(ctx, (r) => companyPlan(r))).toEqual({
      plan: 'pro',
      projectLimit: null,
      readOnly: new Set(),
      trialUsed: false,
    });

    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'cancelada',
      trialEndsAt: null,
      paidUntil: new Date(Date.now() - 10 * DIA),
    });
    expect(await d.forCompany(ctx, (r) => companyPlan(r))).toEqual({
      plan: 'free',
      projectLimit: 3,
      readOnly: new Set([ids[3], ids[4]]),
      trialUsed: false,
    });
  });

  it('marca o teste como usado quando a empresa já teve o teste do Pro', async () => {
    const { d, ctx, companyId } = await empresaDeTeste();
    expect((await d.forCompany(ctx, (r) => companyPlan(r))).trialUsed).toBe(false);
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'cancelada',
      trialEndsAt: new Date(Date.now() - 20 * DIA),
      paidUntil: null,
    });
    const plano = await d.forCompany(ctx, (r) => companyPlan(r));
    expect(plano.plan).toBe('free');
    expect(plano.trialUsed).toBe(true);
  });
});
