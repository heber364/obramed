import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createProjectWithinLimit, companyPlan, canCreateProject } from '@/domain/rules/projects';
import { ACTIVE_PROJECTS_ON_FREE } from '@/domain/rules/plans';
import { createMemoryData } from '@/infra/memory/memory-data';

const DAY = 24 * 60 * 60 * 1000;

async function testCompany() {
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

describe('project rules', () => {
  it('Free allows 3 active projects and Pro has no limit', () => {
    expect(ACTIVE_PROJECTS_ON_FREE).toBe(3);
    expect(canCreateProject(2, 'free')).toBe(true);
    expect(canCreateProject(3, 'free')).toBe(false);
    expect(canCreateProject(50, 'pro')).toBe(true);
  });

  it('on Free creates 3 projects and blocks the 4th', async () => {
    const { d, ctx } = await testCompany();
    for (const name of ['Casa 1', 'Casa 2', 'Casa 3']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: name }));
      expect(r.ok).toBe(true);
    }
    const wednesday = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: 'Casa 4' }));
    expect(wednesday).toMatchObject({ ok: false, reason: 'limite_do_plano' });
    expect(await d.forCompany(ctx, (r) => r.projects.countActive())).toBe(3);
  });

  it('after archiving a project, creating another is freed', async () => {
    const { d, ctx } = await testCompany();
    const ids: string[] = [];
    for (const name of ['Casa 1', 'Casa 2', 'Casa 3']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: name }));
      if (r.ok) ids.push(r.project.id);
    }
    await d.forCompany(ctx, (r) => r.projects.archive(ids[0]!));
    const other = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: 'Outra' }));
    expect(other.ok).toBe(true);
  });

  it('on Pro creates the 4th project', async () => {
    const { d, ctx, companyId } = await testCompany();
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(Date.now() + 30 * DAY),
    });
    for (const name of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: name }));
      expect(r.ok).toBe(true);
    }
  });

  it('when Pro ends, the projects beyond the 3rd become view only', async () => {
    const { d, ctx, companyId } = await testCompany();
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'ativa',
      trialEndsAt: null,
      paidUntil: new Date(Date.now() + DAY),
    });
    const ids: string[] = [];
    for (const name of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4', 'Casa 5']) {
      const r = await d.forCompany(ctx, (repos) => createProjectWithinLimit(repos, { name: name }));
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
      paidUntil: new Date(Date.now() - 10 * DAY),
    });
    expect(await d.forCompany(ctx, (r) => companyPlan(r))).toEqual({
      plan: 'free',
      projectLimit: 3,
      readOnly: new Set([ids[3], ids[4]]),
      trialUsed: false,
    });
  });

  it('marks the trial as used when the company already had the Pro trial', async () => {
    const { d, ctx, companyId } = await testCompany();
    expect((await d.forCompany(ctx, (r) => companyPlan(r))).trialUsed).toBe(false);
    d.changeSubscription(companyId, {
      plan: 'pro',
      status: 'cancelada',
      trialEndsAt: new Date(Date.now() - 20 * DAY),
      paidUntil: null,
    });
    const plan = await d.forCompany(ctx, (r) => companyPlan(r));
    expect(plan.plan).toBe('free');
    expect(plan.trialUsed).toBe(true);
  });
});
