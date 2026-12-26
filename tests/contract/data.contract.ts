/**
 * Contract tests of the data ports (src/domain/repositories.ts).
 * EVERY adapter must pass here: today Postgres and the in-memory one.
 * A new adapter (another database, another library) only gets in if it passes.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { todayInSaoPaulo } from '@/lib/dates';
import { trialEndsAt } from '@/domain/rules/billing';
import type {
  Photo,
  Subscription,
  BillingEvent,
  NewPhoto,
  NewEntry,
  NewDiaryEntry,
  Project,
  TotalByCategory,
} from '@/domain/entities';
import type { Data, NewAccount } from '@/domain/repositories';
import {
  SubscriptionInOtherStatus,
  PlanLimit,
  ReadOnlyProject,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
} from '@/domain/rules/plans';

function newAccount(): NewAccount {
  const userId = randomUUID();
  return {
    userId: userId,
    companyId: randomUUID(),
    email: `${userId}@teste.invalid`,
    name: 'Pessoa de teste',
    passwordHash: 'hash-de-teste',
    companyName: 'Empresa de teste',
  };
}

/** Plays the billing role in the tests: the app does not change subscriptions. */
export type ChangeSubscription = (d: Data, companyId: string, a: Subscription) => Promise<void>;

export function testDataContract(
  name: string,
  create: () => Data,
  changeSubscription: ChangeSubscription,
): void {
  describe(`data contract: ${name}`, () => {
    it('creates an account and finds the user by email', async () => {
      const d = create();
      const account = newAccount();
      expect(await d.createAccount(account)).toBe('criada');
      const user = await d.users.findByEmail(account.email);
      expect(user).toMatchObject({
        id: account.userId,
        email: account.email,
        passwordHash: account.passwordHash,
      });
      expect(await d.companiesOfUser(account.userId)).toEqual([account.companyId]);
    });

    it('refuses a repeated email without creating anything half done', async () => {
      const d = create();
      const account = newAccount();
      await d.createAccount(account);
      const repeated = { ...newAccount(), email: account.email };
      expect(await d.createAccount(repeated)).toBe('email_em_uso');
      expect(await d.companiesOfUser(repeated.userId)).toEqual([]);
    });

    it("one company's projects do not show for another", async () => {
      const d = create();
      const a = newAccount();
      const b = newAccount();
      await d.createAccount(a);
      await d.createAccount(b);
      const ctxA = { companyId: a.companyId, userId: a.userId };
      const ctxB = { companyId: b.companyId, userId: b.userId };

      const projectA = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Casa da A' }));
      await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Casa da B' }));
      expect(projectA.companyId).toBe(a.companyId);

      const viewsByA = await d.forCompany(ctxA, (r) => r.projects.list());
      expect(viewsByA.map((o) => o.name)).toEqual(['Casa da A']);
      const viewsByB = await d.forCompany(ctxB, (r) => r.projects.list());
      expect(viewsByB.map((o) => o.name)).toEqual(['Casa da B']);
    });

    describe('projects', () => {
      async function twoCompanies(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        return {
          a,
          ctxA: { companyId: a.companyId, userId: a.userId },
          ctxB: { companyId: b.companyId, userId: b.userId },
        };
      }

      it('creates a project with all the data and finds it by id', async () => {
        const d = create();
        const { a, ctxA } = await twoCompanies(d);
        const created = await d.forCompany(ctxA, (r) =>
          r.projects.create({
            name: 'Casa de teste',
            address: 'Rua Inventada, 1',
            startDate: '2026-09-02',
            plannedValueCents: 25_000_000_00,
          }),
        );
        expect(created).toMatchObject({
          companyId: a.companyId,
          name: 'Casa de teste',
          address: 'Rua Inventada, 1',
          startDate: '2026-09-02',
          plannedValueCents: 25_000_000_00,
          createdBy: a.userId,
          createdByName: 'Pessoa de teste',
          archivedAt: null,
        });
        const located = await d.forCompany(ctxA, (r) => r.projects.find(created.id));
        expect(located).toEqual(created);
      });

      it('optional fields stay empty', async () => {
        const d = create();
        const { ctxA } = await twoCompanies(d);
        const newOne = { name: 'Só o nome', startDate: '2026-12-01' };
        const project = await d.forCompany(ctxA, (r) => r.projects.create(newOne));
        expect(project).toMatchObject({ address: null, plannedValueCents: null, startDate: '2026-12-01' });
      });

      it('a lookup with an id that is not a uuid returns undefined without an error', async () => {
        const d = create();
        const { ctxA } = await twoCompanies(d);
        expect(await d.forCompany(ctxA, (r) => r.projects.find('nao-e-uuid'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.projects.archive('nao-e-uuid'))).toBe(false);
        expect(
          await d.forCompany(ctxA, (r) => r.projects.update('nao-e-uuid', { name: 'x' })),
        ).toBeUndefined();
      });

      it('changes only the fields sent', async () => {
        const d = create();
        const { ctxA } = await twoCompanies(d);
        const project = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Antes', address: 'Rua A', startDate: '2026-01-10' }),
        );
        const changed = await d.forCompany(ctxA, (r) =>
          r.projects.update(project.id, { name: 'Depois', plannedValueCents: 1000 }),
        );
        expect(changed).toMatchObject({
          name: 'Depois',
          address: 'Rua A',
          startDate: '2026-01-10',
          plannedValueCents: 1000,
        });
      });

      it('archiving takes the project out of the active ones, but does not delete it', async () => {
        const d = create();
        const { ctxA } = await twoCompanies(d);
        const newOne = { name: 'Vai arquivar', startDate: '2026-01-10' };
        const project = await d.forCompany(ctxA, (r) => r.projects.create(newOne));
        expect(await d.forCompany(ctxA, (r) => r.projects.countActive())).toBe(1);

        expect(await d.forCompany(ctxA, (r) => r.projects.archive(project.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.projects.archive(project.id))).toBe(false);

        expect(await d.forCompany(ctxA, (r) => r.projects.countActive())).toBe(0);
        expect(await d.forCompany(ctxA, (r) => r.projects.listActive())).toEqual([]);
        const all = await d.forCompany(ctxA, (r) => r.projects.list());
        expect(all.map((o) => o.id)).toEqual([project.id]);
        expect(all[0]?.archivedAt).toBeInstanceOf(Date);
      });

      it('lists active ones from the newest to the oldest', async () => {
        const d = create();
        const { ctxA } = await twoCompanies(d);
        await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Primeira', startDate: '2026-01-10' }));
        await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Segunda', startDate: '2026-01-11' }));
        const activeOnes = await d.forCompany(ctxA, (r) => r.projects.listActive());
        expect(activeOnes.map((o) => o.name)).toEqual(['Segunda', 'Primeira']);
      });

      it('another company cannot read, change or archive the project', async () => {
        const d = create();
        const { ctxA, ctxB } = await twoCompanies(d);
        const project = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Da A', startDate: '2026-01-10' }),
        );

        expect(await d.forCompany(ctxB, (r) => r.projects.find(project.id))).toBeUndefined();
        const intrusion = { name: 'invasão' };
        expect(await d.forCompany(ctxB, (r) => r.projects.update(project.id, intrusion))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.projects.archive(project.id))).toBe(false);
        expect(await d.forCompany(ctxB, (r) => r.projects.countActive())).toBe(0);

        const ofA = await d.forCompany(ctxA, (r) => r.projects.find(project.id));
        expect(ofA).toMatchObject({ name: 'Da A', archivedAt: null });
      });
    });

    describe('entries', () => {
      async function projectWithTwoCompanies(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const project = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Obra da A', startDate: '2026-12-01' }),
        );
        const projectOfB = await d.forCompany(ctxB, (r) =>
          r.projects.create({ name: 'Obra da B', startDate: '2026-12-01' }),
        );
        return { a, ctxA, ctxB, project, projectOfB };
      }

      const expense = (projectId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
        projectId: projectId,
        type: 'despesa',
        category: 'material',
        amountCents: 1_480_00,
        date: '2026-12-10',
        description: 'Cimento e areia',
        ...extra,
      });

      it('records an expense and finds it by id, with who recorded it', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const created = await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id)));
        expect(created).toMatchObject({
          companyId: a.companyId,
          projectId: project.id,
          type: 'despesa',
          category: 'material',
          amountCents: 1_480_00,
          date: '2026-12-10',
          description: 'Cimento e areia',
          createdBy: a.userId,
          createdByName: 'Pessoa de teste',
          updatedBy: null,
          updatedAt: null,
        });
        expect(created?.createdAt).toBeInstanceOf(Date);
        const located = await d.forCompany(ctxA, (r) => r.entries.find(created!.id));
        expect(located).toEqual(created);
      });

      it('description is optional', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const withoutDescription = { ...expense(project.id), description: undefined };
        const created = await d.forCompany(ctxA, (r) => r.entries.create(withoutDescription));
        expect(created?.description).toBeNull();
      });

      it('does not record in a project that does not exist or belongs to another company', async () => {
        const d = create();
        const { ctxA, projectOfB } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (r) => r.entries.create(expense(projectOfB.id)))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.create(expense(randomUUID())))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.create(expense('nao-e-uuid')))).toBeUndefined();
        // The transaction is still usable after the refusal.
        const result = await d.forCompany(ctxA, async (r) => {
          await r.entries.create(expense(projectOfB.id));
          return r.projects.countActive();
        });
        expect(result).toBe(1);
      });

      it('lists from the newest to the oldest and filters by period, type and category', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        // One entry per transaction, as on the screen.
        const newOnes: NewEntry[] = [
          expense(project.id, { date: '2026-11-30', description: 'Novembro' }),
          expense(project.id, { date: '2026-12-02', description: 'Dia 2, primeiro' }),
          expense(project.id, { date: '2026-12-02', description: 'Dia 2, segundo' }),
          expense(project.id, { date: '2026-12-05', category: 'outros', description: 'Outra despesa' }),
          {
            ...expense(project.id, { date: '2026-12-20', description: 'Outra receita' }),
            type: 'receita',
            category: 'outros',
          },
        ];
        for (const fresh of newOnes) await d.forCompany(ctxA, (r) => r.entries.create(fresh));

        const december = { projectId: project.id, from: '2026-12-01', to: '2026-12-31' };
        const ofMonth = await d.forCompany(ctxA, (r) => r.entries.list(december));
        expect(ofMonth.map((l) => l.description)).toEqual([
          'Outra receita',
          'Outra despesa',
          'Dia 2, segundo',
          'Dia 2, primeiro',
        ]);

        const otherExpenses = await d.forCompany(ctxA, (r) =>
          r.entries.list({ ...december, type: 'despesa', category: 'outros' }),
        );
        expect(otherExpenses.map((l) => l.description)).toEqual(['Outra despesa']);

        const everything = await d.forCompany(ctxA, (r) => r.entries.list({ projectId: project.id }));
        expect(everything).toHaveLength(5);
      });

      it('sums by type and category, without the deleted ones', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const totals = await d.forCompany(ctxA, async (r) => {
          await r.entries.create(expense(project.id, { amountCents: 100_00 }));
          await r.entries.create(expense(project.id, { amountCents: 250_50 }));
          const deleted = await r.entries.create(expense(project.id, { amountCents: 9_999_00 }));
          await r.entries.delete(deleted!.id);
          await r.entries.create(expense(project.id, { category: 'mao_de_obra', amountCents: 800_00 }));
          await r.entries.create({ ...expense(project.id), type: 'receita', category: 'parcela_caixa' });
          return r.entries.totalsByCategory({ projectId: project.id });
        });
        const sort = (t: TotalByCategory[]) =>
          [...t].sort((x, y) => `${x.type}${x.category}`.localeCompare(`${y.type}${y.category}`));
        expect(sort(totals)).toEqual([
          { type: 'despesa', category: 'mao_de_obra', count: 1, totalCents: 800_00 },
          { type: 'despesa', category: 'material', count: 2, totalCents: 350_50 },
          { type: 'receita', category: 'parcela_caixa', count: 1, totalCents: 1_480_00 },
        ]);
        const empty = await d.forCompany(ctxA, (r) =>
          r.entries.totalsByCategory({ projectId: project.id, from: '2027-01-01' }),
        );
        expect(empty).toEqual([]);
      });

      it('changes only the fields sent and records who changed it', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const created = await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id)));
        const modified = await d.forCompany(ctxA, (r) =>
          r.entries.update(created!.id, { amountCents: 1_500_00, description: null }),
        );
        expect(modified).toMatchObject({
          category: 'material',
          date: '2026-12-10',
          amountCents: 1_500_00,
          description: null,
          updatedBy: a.userId,
          updatedByName: 'Pessoa de teste',
        });
        expect(modified?.updatedAt).toBeInstanceOf(Date);
      });

      it('deleting takes it out of the reads and does not allow changing or deleting again', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const created = await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id)));
        const id = created!.id;
        expect(await d.forCompany(ctxA, (r) => r.entries.delete(id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.entries.delete(id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.entries.find(id))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.update(id, { amountCents: 1 }))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.list({ projectId: project.id }))).toEqual([]);
      });

      it('an id that is not a uuid returns empty without an error', async () => {
        const d = create();
        const { ctxA } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (r) => r.entries.find('nao-e-uuid'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.delete('nao-e-uuid'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.entries.update('nao-e-uuid', {}))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.entries.list({ projectId: 'nao-e-uuid' }))).toEqual([]);
        const totals = await d.forCompany(ctxA, (r) => r.entries.totalsByCategory({ projectId: 'x' }));
        expect(totals).toEqual([]);
      });

      it('another company cannot read, change, delete or sum the entry', async () => {
        const d = create();
        const { ctxA, ctxB, project } = await projectWithTwoCompanies(d);
        const created = await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id)));
        const id = created!.id;

        expect(await d.forCompany(ctxB, (r) => r.entries.find(id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.entries.update(id, { amountCents: 1 }))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.entries.delete(id))).toBe(false);
        expect(await d.forCompany(ctxB, (r) => r.entries.list({ projectId: project.id }))).toEqual([]);
        const totalsB = await d.forCompany(ctxB, (r) =>
          r.entries.totalsByCategory({ projectId: project.id }),
        );
        expect(totalsB).toEqual([]);

        const ofA = await d.forCompany(ctxA, (r) => r.entries.find(id));
        expect(ofA).toMatchObject({ amountCents: 1_480_00, updatedBy: null });
      });
    });

    it('stores, finds and removes sessions', async () => {
      const d = create();
      const account = newAccount();
      await d.createAccount(account);
      const session = {
        idHash: randomUUID().replaceAll('-', ''),
        userId: account.userId,
        companyId: account.companyId,
        expiresAt: new Date(Date.now() + 60_000),
      };
      await d.sessions.create(session);
      const located = await d.sessions.find(session.idHash);
      expect(located?.userId).toBe(account.userId);
      expect(located?.expiresAt.getTime()).toBe(session.expiresAt.getTime());
      await d.sessions.remove(session.idHash);
      expect(await d.sessions.find(session.idHash)).toBeUndefined();
    });

    it('counts, records and clears login attempts by key', async () => {
      const d = create();
      const key = `email:${randomUUID()}`;
      const other = `ip:${randomUUID()}`;
      const since = new Date(Date.now() - 60_000);
      await d.loginAttempts.record([key, key, other]);
      expect(await d.loginAttempts.countSince([key, other], since)).toEqual({ [key]: 2, [other]: 1 });
      await d.loginAttempts.clear(key);
      expect(await d.loginAttempts.countSince([key], since)).toEqual({ [key]: 0 });
    });

    describe('expense tied to a stage (issue 105)', () => {
      async function projectWithStages(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const project = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const otherProject = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Outra project da A' }),
        );
        const projectOfB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        const [foundation, masonry] = (await d.forCompany(ctxA, (r) =>
          r.stages.saveList(project.id, [
            { name: 'Fundação', weight: 40 },
            { name: 'Alvenaria', weight: 60 },
          ]),
        ))!;
        const [ofOtherProject] = (await d.forCompany(ctxA, (r) =>
          r.stages.saveList(otherProject.id, [{ name: 'Cobertura', weight: 100 }]),
        ))!;
        const [ofB] = (await d.forCompany(ctxB, (r) =>
          r.stages.saveList(projectOfB.id, [{ name: 'Fundação', weight: 100 }]),
        ))!;
        return {
          ctxA,
          ctxB,
          project,
          projectOfB,
          foundation: foundation!,
          masonry: masonry!,
          ofOtherProject: ofOtherProject!,
          ofB: ofB!,
        };
      }

      const expense = (projectId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
        projectId: projectId,
        type: 'despesa',
        category: 'material',
        amountCents: 1_000_00,
        date: '2026-12-10',
        ...extra,
      });

      it('records an expense with and without a stage, with the stage name', async () => {
        const d = create();
        const { ctxA, project, masonry } = await projectWithStages(d);
        const withStage = await d.forCompany(ctxA, (r) =>
          r.entries.create(expense(project.id, { stageId: masonry.id })),
        );
        expect(withStage).toMatchObject({ stageId: masonry.id, stageName: 'Alvenaria' });
        expect(await d.forCompany(ctxA, (r) => r.entries.find(withStage!.id))).toEqual(withStage);
        const withoutStage = await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id)));
        expect(withoutStage).toMatchObject({ stageId: null, stageName: null });
      });

      it('does not accept a stage of another project or another company, when recording and when changing', async () => {
        const d = create();
        const { ctxA, project, ofOtherProject, ofB } = await projectWithStages(d);
        for (const stageId of [ofOtherProject.id, ofB.id, 'nao-e-uuid']) {
          expect(
            await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id, { stageId: stageId }))),
          ).toBeUndefined();
        }
        const posted = await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id)));
        for (const stageId of [ofOtherProject.id, ofB.id]) {
          expect(
            await d.forCompany(ctxA, (r) => r.entries.update(posted!.id, { stageId: stageId })),
          ).toBeUndefined();
        }
        expect((await d.forCompany(ctxA, (r) => r.entries.find(posted!.id)))?.stageId).toBeNull();
      });

      it('income with a stage is refused', async () => {
        const d = create();
        const { ctxA, project, foundation } = await projectWithStages(d);
        await expect(
          d.forCompany(ctxA, (r) =>
            r.entries.create(
              expense(project.id, { type: 'receita', category: 'parcela_caixa', stageId: foundation.id }),
            ),
          ),
        ).rejects.toThrow(/lancamentos_etapa_so_em_despesa/);
      });

      it('changing swaps and removes the stage; without stageId, the stage stays as it is', async () => {
        const d = create();
        const { ctxA, project, foundation, masonry } = await projectWithStages(d);
        const l = await d.forCompany(ctxA, (r) =>
          r.entries.create(expense(project.id, { stageId: foundation.id })),
        );
        const otherField = await d.forCompany(ctxA, (r) => r.entries.update(l!.id, { description: 'Areia' }));
        expect(otherField).toMatchObject({ description: 'Areia', stageId: foundation.id });
        const swapped = await d.forCompany(ctxA, (r) => r.entries.update(l!.id, { stageId: masonry.id }));
        expect(swapped).toMatchObject({ stageId: masonry.id, stageName: 'Alvenaria' });
        const taken = await d.forCompany(ctxA, (r) => r.entries.update(l!.id, { stageId: null }));
        expect(taken).toMatchObject({ stageId: null, stageName: null });
      });

      it('renaming the stage changes the name on old expenses, and archiving keeps the stage on them', async () => {
        const d = create();
        const { ctxA, project, foundation, masonry } = await projectWithStages(d);
        const l = await d.forCompany(ctxA, (r) =>
          r.entries.create(expense(project.id, { stageId: masonry.id })),
        );
        await d.forCompany(ctxA, (r) =>
          r.stages.saveList(project.id, [
            { id: foundation.id, name: 'Fundação', weight: 40 },
            { id: masonry.id, name: 'Alvenaria e reboco', weight: 60 },
          ]),
        );
        expect((await d.forCompany(ctxA, (r) => r.entries.find(l!.id)))?.stageName).toBe(
          'Alvenaria e reboco',
        );
        // Removes Masonry from the list: it is archived, not deleted.
        await d.forCompany(ctxA, (r) =>
          r.stages.saveList(project.id, [{ id: foundation.id, name: 'Fundação', weight: 100 }]),
        );
        expect(await d.forCompany(ctxA, (r) => r.entries.find(l!.id))).toMatchObject({
          stageId: masonry.id,
          stageName: 'Alvenaria e reboco',
        });
      });

      it('sums the expenses by stage: active ones in order, archived after, "Sem etapa" at the end', async () => {
        const d = create();
        const { ctxA, ctxB, project, projectOfB, foundation, masonry, ofB } = await projectWithStages(d);
        await d.forCompany(ctxA, async (r) => {
          await r.entries.create(expense(project.id, { stageId: masonry.id, amountCents: 300 }));
          await r.entries.create(expense(project.id, { stageId: masonry.id, amountCents: 200 }));
          await r.entries.create(expense(project.id, { stageId: foundation.id, amountCents: 100 }));
          await r.entries.create(expense(project.id, { amountCents: 50 }));
          // Out of the sum: income, deleted and out of the period.
          await r.entries.create(expense(project.id, { type: 'receita', category: 'parcela_caixa' }));
          const deleted = await r.entries.create(expense(project.id, { stageId: foundation.id }));
          await r.entries.delete(deleted!.id);
          await r.entries.create(expense(project.id, { stageId: foundation.id, date: '2026-11-30' }));
          // Archives the Foundation: it stays in the sum, after the active ones.
          await r.stages.saveList(project.id, [{ id: masonry.id, name: 'Alvenaria', weight: 100 }]);
        });
        await d.forCompany(ctxB, (r) => r.entries.create(expense(projectOfB.id, { stageId: ofB.id })));

        const filter = { projectId: project.id, from: '2026-12-01', to: '2026-12-31' };
        expect(await d.forCompany(ctxA, (r) => r.entries.totalsByStage(filter))).toEqual([
          {
            stageId: masonry.id,
            name: 'Alvenaria',
            position: 0,
            archived: false,
            count: 2,
            totalCents: 500,
          },
          {
            stageId: foundation.id,
            name: 'Fundação',
            position: 0,
            archived: true,
            count: 1,
            totalCents: 100,
          },
          { stageId: null, name: null, position: null, archived: false, count: 1, totalCents: 50 },
        ]);
        // The other company sees nothing of A's project.
        expect(await d.forCompany(ctxB, (r) => r.entries.totalsByStage(filter))).toEqual([]);
      });

      it('the stage of the last expense, if still active', async () => {
        const d = create();
        const { ctxA, ctxB, project, foundation, masonry } = await projectWithStages(d);
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(project.id))).toBeNull();
        await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id, { stageId: foundation.id })));
        await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id, { stageId: masonry.id })));
        // Income does not count.
        await d.forCompany(ctxA, (r) =>
          r.entries.create(expense(project.id, { type: 'receita', category: 'parcela_caixa' })),
        );
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(project.id))).toBe(masonry.id);
        expect(await d.forCompany(ctxB, (r) => r.entries.lastExpenseStage(project.id))).toBeNull();
        // With the last stage archived, the field goes back to "No stage".
        await d.forCompany(ctxA, (r) =>
          r.stages.saveList(project.id, [{ id: foundation.id, name: 'Fundação', weight: 100 }]),
        );
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(project.id))).toBeNull();
        await d.forCompany(ctxA, (r) => r.entries.create(expense(project.id)));
        expect(await d.forCompany(ctxA, (r) => r.entries.lastExpenseStage(project.id))).toBeNull();
      });
    });

    describe('stages', () => {
      async function projectWithTwoCompanies(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const project = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const projectOfB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, project, projectOfB };
      }

      const three = [
        { name: 'Fundação', weight: 30 },
        { name: 'Alvenaria', weight: 50 },
        { name: 'Pintura', weight: 20 },
      ];

      it('creates the list in order, with 0% in each stage', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const list = await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, three));
        expect(list?.map((e) => [e.name, e.position, e.weight, e.percentComplete])).toEqual([
          ['Fundação', 0, 30, 0],
          ['Alvenaria', 1, 50, 0],
          ['Pintura', 2, 20, 0],
        ]);
        expect(list?.every((e) => e.companyId === a.companyId && e.projectId === project.id)).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.stages.list(project.id))).toEqual(list);
      });

      it('reorders, renames, creates and removes stages, keeping the progress', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const [foundation, masonry, painting] =
          (await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, three))) ?? [];
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(masonry!.id, 40));

        const newOne = await d.forCompany(ctxA, (r) =>
          r.stages.saveList(project.id, [
            { id: masonry!.id, name: 'Alvenaria e reboco', weight: 50 },
            { id: foundation!.id, name: 'Fundação', weight: 30 },
            { name: 'Cobertura', weight: 20 },
          ]),
        );
        expect(newOne?.map((e) => [e.name, e.position, e.weight, e.percentComplete])).toEqual([
          ['Alvenaria e reboco', 0, 50, 40],
          ['Fundação', 1, 30, 0],
          ['Cobertura', 2, 20, 0],
        ]);
        expect(newOne?.[0]?.updatedBy).toBe(a.userId);
        // The removed stage disappears from reads, but its history stays.
        expect(await d.forCompany(ctxA, (r) => r.stages.find(painting!.id))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.stages.history(masonry!.id))).toHaveLength(1);
      });

      it('refuses the whole list if an id is not an active stage of the project', async () => {
        const d = create();
        const { ctxA, ctxB, project, projectOfB } = await projectWithTwoCompanies(d);
        const ofA = (await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, three))) ?? [];
        const ofB = (await d.forCompany(ctxB, (r) => r.stages.saveList(projectOfB.id, three))) ?? [];
        const otherProject = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Outra project da A' }),
        );

        for (const id of [ofB[0]!.id, randomUUID(), 'nao-e-uuid']) {
          expect(
            await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, [{ id, name: 'X', weight: 100 }])),
          ).toBeUndefined();
        }
        // Stage of the same company, but of another project.
        expect(
          await d.forCompany(ctxA, (r) =>
            r.stages.saveList(otherProject.id, [{ id: ofA[0]!.id, name: 'X', weight: 100 }]),
          ),
        ).toBeUndefined();
        // Id repetido.
        expect(
          await d.forCompany(ctxA, (r) =>
            r.stages.saveList(project.id, [
              { id: ofA[0]!.id, name: 'X', weight: 50 },
              { id: ofA[0]!.id, name: 'Y', weight: 50 },
            ]),
          ),
        ).toBeUndefined();
        // Nothing changed, and the transaction is still usable.
        expect(await d.forCompany(ctxA, (r) => r.stages.list(project.id))).toEqual(ofA);
      });

      it('does not save a list in a project of another company, nonexistent or with an invalid id', async () => {
        const d = create();
        const { ctxA, projectOfB } = await projectWithTwoCompanies(d);
        for (const projectId of [projectOfB.id, randomUUID(), 'nao-e-uuid']) {
          expect(await d.forCompany(ctxA, (r) => r.stages.saveList(projectId, three))).toBeUndefined();
          expect(await d.forCompany(ctxA, (r) => r.stages.list(projectId))).toEqual([]);
        }
      });

      it('updates the progress and keeps the history, from the newest to the oldest', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const [stage] = (await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, three))) ?? [];
        const id = stage!.id;

        const first = await d.forCompany(ctxA, (r) => r.stages.updateProgress(id, 50));
        expect(first?.status).toBe('salvo');
        expect(first?.stage).toMatchObject({ percentComplete: 50, updatedBy: a.userId });
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(id, 40)); // correction downwards

        const h = await d.forCompany(ctxA, (r) => r.stages.history(id));
        expect(h.map((m) => [m.from, m.to])).toEqual([
          [50, 40],
          [0, 50],
        ]);
        expect(h[0]).toMatchObject({ stageId: id, createdBy: a.userId, createdByName: 'Pessoa de teste' });
      });

      it('no change does not enter the history', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const [stage] = (await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, three))) ?? [];
        const r1 = await d.forCompany(ctxA, (r) => r.stages.updateProgress(stage!.id, 0));
        expect(r1?.status).toBe('sem_mudanca');
        expect(await d.forCompany(ctxA, (r) => r.stages.history(stage!.id))).toEqual([]);
      });

      it('with an expected value different from the current one, warns and does not save', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const [stage] = (await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, three))) ?? [];
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(stage!.id, 60));
        // The screen was opened when the stage was at 0%.
        const r = await d.forCompany(ctxA, (rr) => rr.stages.updateProgress(stage!.id, 30, 0));
        expect(r?.status).toBe('mudou_antes');
        expect(r?.stage.percentComplete).toBe(60);
        expect(await d.forCompany(ctxA, (rr) => rr.stages.history(stage!.id))).toHaveLength(1);
        // Com o valor certo, grava.
        const ok = await d.forCompany(ctxA, (rr) => rr.stages.updateProgress(stage!.id, 30, 60));
        expect(ok?.status).toBe('salvo');
      });

      it('another company cannot read, change, see the history or remove a stage', async () => {
        const d = create();
        const { ctxA, ctxB, project, projectOfB } = await projectWithTwoCompanies(d);
        const [stage] = (await d.forCompany(ctxA, (r) => r.stages.saveList(project.id, three))) ?? [];
        await d.forCompany(ctxA, (r) => r.stages.updateProgress(stage!.id, 50));

        expect(await d.forCompany(ctxB, (r) => r.stages.list(project.id))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.stages.find(stage!.id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.stages.updateProgress(stage!.id, 100))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.stages.history(stage!.id))).toEqual([]);
        // B saving their own list does not remove A's stage.
        await d.forCompany(ctxB, (r) => r.stages.saveList(projectOfB.id, []));
        expect(await d.forCompany(ctxA, (r) => r.stages.find(stage!.id))).toMatchObject({
          percentComplete: 50,
        });
      });

      it('ids that are not uuid come back empty', async () => {
        const d = create();
        const { ctxA } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (r) => r.stages.find('1 or 1=1'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.stages.updateProgress('x', 10))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.stages.history('x'))).toEqual([]);
      });
    });
    describe('diary', () => {
      async function projectWithTwoCompanies(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const project = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const projectOfB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, project, projectOfB };
      }

      const day = (projectId: string, data = '2026-12-15'): NewDiaryEntry => ({
        projectId: projectId,
        date: data,
        weather: 'sol',
        crewSize: 6,
        services: 'Concretagem da laje do 2º andar',
      });

      it('records the day and finds it by date, with who recorded it', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(day(project.id)));
        expect(r).toMatchObject({
          status: 'salvo',
          entry: {
            projectId: project.id,
            companyId: a.companyId,
            date: '2026-12-15',
            weather: 'sol',
            crewSize: 6,
            services: 'Concretagem da laje do 2º andar',
            createdBy: a.userId,
            createdByName: 'Pessoa de teste',
            updatedAt: null,
          },
        });
        const located = await d.forCompany(ctxA, (repos) => repos.diary.findByDate(project.id, '2026-12-15'));
        expect(located).toEqual(r?.status === 'salvo' ? r.entry : undefined);
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate(project.id, '2026-12-14')),
        ).toBeUndefined();
      });

      it('a second diary entry on the same day returns day already recorded and does not save', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        await d.forCompany(ctxA, (repos) => repos.diary.create(day(project.id)));
        const second = await d.forCompany(ctxA, (repos) =>
          repos.diary.create({ ...day(project.id), weather: 'chuva', services: 'Outro texto' }),
        );
        expect(second).toEqual({ status: 'dia_ja_registrado' });
        const list = await d.forCompany(ctxA, (repos) => repos.diary.list(project.id));
        expect(list).toHaveLength(1);
        expect(list[0]).toMatchObject({ weather: 'sol' });
      });

      it('the same date can have a diary entry in different projects', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const other = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Outra obra' }));
        await d.forCompany(ctxA, (repos) => repos.diary.create(day(project.id)));
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(day(other.id)))).toMatchObject({
          status: 'salvo',
        });
      });

      it('lists from the newest day to the oldest, 20 at a time, and loads more before a date', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        await d.forCompany(ctxA, async (repos) => {
          for (let i = 1; i <= 25; i++)
            await repos.diary.create(day(project.id, `2026-11-${String(i).padStart(2, '0')}`));
        });
        const first = await d.forCompany(ctxA, (repos) => repos.diary.list(project.id));
        expect(first).toHaveLength(20);
        expect(first[0]?.date).toBe('2026-11-25');
        expect(first[19]?.date).toBe('2026-11-06');
        const remainder = await d.forCompany(ctxA, (repos) =>
          repos.diary.list(project.id, { before: first[19]!.date }),
        );
        expect(remainder.map((r) => r.date)).toEqual([
          '2026-11-05',
          '2026-11-04',
          '2026-11-03',
          '2026-11-02',
          '2026-11-01',
        ]);
        expect(await d.forCompany(ctxA, (repos) => repos.diary.list(project.id, { limit: 3 }))).toHaveLength(
          3,
        );
      });

      it('changes only the fields sent and records who changed it', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(day(project.id)));
        const id = r?.status === 'salvo' ? r.entry.id : '';
        const modified = await d.forCompany(ctxA, (repos) => repos.diary.update(id, { crewSize: 8 }));
        expect(modified).toMatchObject({
          status: 'salvo',
          entry: { crewSize: 8, weather: 'sol', updatedBy: a.userId, updatedByName: 'Pessoa de teste' },
        });
        expect(modified?.status === 'salvo' && modified.entry.updatedAt).toBeInstanceOf(Date);
      });

      it('changing to a date that already has a diary entry returns day already recorded and changes nothing', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        await d.forCompany(ctxA, (repos) => repos.diary.create(day(project.id, '2026-12-14')));
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(day(project.id, '2026-12-15')));
        const id = r?.status === 'salvo' ? r.entry.id : '';
        // In the same unit of work, to prove that the refusal does not bring down the rest.
        const { refusal, after } = await d.forCompany(ctxA, async (repos) => ({
          refusal: await repos.diary.update(id, { date: '2026-12-14', crewSize: 1 }),
          after: await repos.diary.update(id, { crewSize: 9 }),
        }));
        expect(refusal).toEqual({ status: 'dia_ja_registrado' });
        expect(after).toMatchObject({ status: 'salvo', entry: { date: '2026-12-15', crewSize: 9 } });
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate(project.id, '2026-12-14')),
        ).toMatchObject({ crewSize: 6 });
      });

      it('does not record in a project that does not exist or belongs to another company', async () => {
        const d = create();
        const { ctxA, projectOfB } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(day(projectOfB.id)))).toBeUndefined();
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(day(randomUUID())))).toBeUndefined();
      });

      it('another company cannot read, list or change the entry', async () => {
        const d = create();
        const { ctxA, ctxB, project } = await projectWithTwoCompanies(d);
        const r = await d.forCompany(ctxA, (repos) => repos.diary.create(day(project.id)));
        const id = r?.status === 'salvo' ? r.entry.id : '';
        expect(await d.forCompany(ctxB, (repos) => repos.diary.list(project.id))).toEqual([]);
        expect(
          await d.forCompany(ctxB, (repos) => repos.diary.findByDate(project.id, '2026-12-15')),
        ).toBeUndefined();
        expect(await d.forCompany(ctxB, (repos) => repos.diary.update(id, { crewSize: 0 }))).toBeUndefined();
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate(project.id, '2026-12-15')),
        ).toMatchObject({ crewSize: 6 });
      });

      it('invalid ids and dates come back empty without an error', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (repos) => repos.diary.list('1 or 1=1'))).toEqual([]);
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.list(project.id, { before: "x' or '1'='1" })),
        ).toEqual([]);
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate('x', '2026-12-15')),
        ).toBeUndefined();
        expect(
          await d.forCompany(ctxA, (repos) => repos.diary.findByDate(project.id, 'ontem')),
        ).toBeUndefined();
        expect(await d.forCompany(ctxA, (repos) => repos.diary.create(day('x')))).toBeUndefined();
        expect(await d.forCompany(ctxA, (repos) => repos.diary.update('x', { crewSize: 1 }))).toBeUndefined();
      });
    });

    describe('crew and who came on the day (issue 73)', () => {
      async function scenario(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const project = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const diaryEntry = async (data: string) => {
          const r = await d.forCompany(ctxA, (repos) =>
            repos.diary.create({
              projectId: project.id,
              date: data,
              weather: 'sol',
              crewSize: 3,
              services: 'Reboco',
            }),
          );
          if (r?.status !== 'salvo') throw new Error('registro não salvo');
          return r.entry.id;
        };
        return { ctxA, ctxB, project, diaryEntry };
      }

      it('registers, lists by name, edits and removes from the crew without deleting', async () => {
        const d = create();
        const { ctxA } = await scenario(d);
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        const ana = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ana', jobTitle: 'Servente' }));
        expect(ze).toMatchObject({ name: 'Ze', jobTitle: 'Pedreiro', archivedAt: null });
        expect(ze.createdAt).toBeInstanceOf(Date);
        expect((await d.forCompany(ctxA, (r) => r.crew.list())).map((p) => p.name)).toEqual(['Ana', 'Ze']);
        expect(
          await d.forCompany(ctxA, (r) => r.crew.update(ze.id, { jobTitle: 'Mestre de obras' })),
        ).toMatchObject({
          name: 'Ze',
          jobTitle: 'Mestre de obras',
        });
        expect(await d.forCompany(ctxA, (r) => r.crew.archive(ana.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.crew.archive(ana.id))).toBe(false);
        expect((await d.forCompany(ctxA, (r) => r.crew.list())).map((p) => p.name)).toEqual(['Ze']);
        const all = await d.forCompany(ctxA, (r) => r.crew.list({ withArchived: true }));
        expect(all.map((p) => p.name)).toEqual(['Ana', 'Ze']);
        expect(all[0]?.archivedAt).toBeInstanceOf(Date);
        expect(await d.forCompany(ctxA, (r) => r.crew.update(ana.id, { name: 'Outra' }))).toBeUndefined();
        expect((await d.forCompany(ctxA, (r) => r.crew.find(ana.id)))?.name).toBe('Ana');
        expect(await d.forCompany(ctxA, (r) => r.crew.restore(ze.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.restore(ana.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.crew.restore(ana.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.restore('x'))).toBe(false);
        expect((await d.forCompany(ctxA, (r) => r.crew.list())).map((p) => p.name)).toEqual(['Ana', 'Ze']);
      });

      it("swaps who came; whoever stays keeps the role of the day, whoever enters gets today's", async () => {
        const d = create();
        const { ctxA, project, diaryEntry } = await scenario(d);
        const id = await diaryEntry('2026-12-15');
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        const ana = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ana', jobTitle: 'Servente' }));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id, ze.id]))).toBe(true);
        await d.forCompany(ctxA, (r) => r.crew.update(ze.id, { jobTitle: 'Mestre de obras' }));
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id, ana.id]));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([
          { memberId: ana.id, jobTitle: 'Servente' },
          { memberId: ze.id, jobTitle: 'Pedreiro' },
        ]);
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ana.id]));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([
          { memberId: ana.id, jobTitle: 'Servente' },
        ]);
        // The crew number belongs to the rule; the repository does not touch it.
        expect(await d.forCompany(ctxA, (r) => r.diary.findByDate(project.id, '2026-12-15'))).toMatchObject({
          crewSize: 3,
        });
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, []));
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([]);
      });

      it('who came before comes from the last previous day with someone marked', async () => {
        const d = create();
        const { ctxA, project, diaryEntry } = await scenario(d);
        const ids = [
          await diaryEntry('2026-12-10'),
          await diaryEntry('2026-12-12'),
          await diaryEntry('2026-12-13'),
        ];
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        const ana = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ana', jobTitle: 'Servente' }));
        await d.forCompany(ctxA, async (r) => {
          await r.crew.saveAttendance(ids[0]!, [ze.id]);
          await r.crew.saveAttendance(ids[1]!, [ze.id, ana.id]);
        });
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(project.id, '2026-12-14'))).toEqual([
          ana.id,
          ze.id,
        ]);
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(project.id, '2026-12-12'))).toEqual([
          ze.id,
        ]);
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(project.id, '2026-12-10'))).toEqual(
          [],
        );
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance('x', '2026-12-14'))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.crew.previousAttendance(project.id, 'ontem'))).toEqual([]);
      });

      it('another company cannot see, change, remove or mark the crew', async () => {
        const d = create();
        const { ctxA, ctxB, project, diaryEntry } = await scenario(d);
        const id = await diaryEntry('2026-12-15');
        const ze = await d.forCompany(ctxA, (r) => r.crew.create({ name: 'Ze', jobTitle: 'Pedreiro' }));
        await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id]));
        expect(await d.forCompany(ctxB, (r) => r.crew.list({ withArchived: true }))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.crew.find(ze.id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.crew.update(ze.id, { name: 'B' }))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.crew.archive(ze.id))).toBe(false);
        await d.forCompany(ctxA, (r) => r.crew.archive(ze.id));
        expect(await d.forCompany(ctxB, (r) => r.crew.restore(ze.id))).toBe(false);
        await d.forCompany(ctxA, (r) => r.crew.restore(ze.id));
        expect(await d.forCompany(ctxB, (r) => r.crew.attendanceForEntry(id))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.crew.saveAttendance(id, []))).toBe(false);
        expect(await d.forCompany(ctxB, (r) => r.crew.previousAttendance(project.id, '2026-12-16'))).toEqual(
          [],
        );
        // B registers their own person, but cannot mark them on A's day.
        const ofB = await d.forCompany(ctxB, (r) => r.crew.create({ name: 'Bia', jobTitle: 'Pintor' }));
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, [ze.id, ofB.id]))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry(id))).toEqual([
          { memberId: ze.id, jobTitle: 'Pedreiro' },
        ]);
        expect(await d.forCompany(ctxA, (r) => r.crew.find(ze.id))).toMatchObject({ name: 'Ze' });
      });

      it('invalid ids come back empty without an error', async () => {
        const d = create();
        const { ctxA, diaryEntry } = await scenario(d);
        const id = await diaryEntry('2026-12-15');
        expect(await d.forCompany(ctxA, (r) => r.crew.find('1 or 1=1'))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.crew.update('x', { name: 'A' }))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.crew.archive('x'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.attendanceForEntry('x'))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance('x', []))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.crew.saveAttendance(id, ["x' or '1'='1"]))).toBe(false);
      });
    });

    describe('photos', () => {
      async function projectWithTwoCompanies(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const project = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Obra da A' }));
        const other = await d.forCompany(ctxA, (r) => r.projects.create({ name: 'Outra project da A' }));
        const projectOfB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, project, other, projectOfB };
      }

      const photo = (projectId: string, size = 1000, diaryDateValue = todayInSaoPaulo()): NewPhoto => {
        const key = `f/${randomBytes(32).toString('base64url')}`;
        return {
          projectId: projectId,
          key: key,
          thumbnailKey: `${key}-m`,
          type: 'image/jpeg',
          thumbnailType: 'image/webp',
          size: size,
          thumbnailSize: 100,
          width: 1600,
          height: 1200,
          diaryDate: diaryDateValue,
        };
      };

      it('stores the photo with who uploaded it and finds it by id', async () => {
        const d = create();
        const { a, ctxA, project } = await projectWithTwoCompanies(d);
        const newOne = photo(project.id);
        const created = await d.forCompany(ctxA, (r) => r.photos.create(newOne));
        expect(created).toMatchObject({
          ...newOne,
          companyId: a.companyId,
          createdBy: a.userId,
          createdByName: 'Pessoa de teste',
        });
        expect(await d.forCompany(ctxA, (r) => r.photos.find(created!.id))).toEqual(created);
      });

      it('lists the project photos, from the newest to the oldest, without those of another project', async () => {
        const d = create();
        const { ctxA, project, other } = await projectWithTwoCompanies(d);
        const first = await d.forCompany(ctxA, (r) => r.photos.create(photo(project.id)));
        const monday = await d.forCompany(ctxA, (r) => r.photos.create(photo(project.id)));
        await d.forCompany(ctxA, (r) => r.photos.create(photo(other.id)));
        const list = await d.forCompany(ctxA, (r) => r.photos.list(project.id));
        expect(list.map((f) => f.id)).toEqual([monday!.id, first!.id]);
      });

      it('stores the diary day of the photo and lists the photos of a day (issue 72)', async () => {
        const d = create();
        const { ctxA, project, other } = await projectWithTwoCompanies(d);
        const ofYesterday = await d.forCompany(ctxA, (r) =>
          r.photos.create(photo(project.id, 1000, '2026-12-10')),
        );
        const ofToday = await d.forCompany(ctxA, (r) =>
          r.photos.create(photo(project.id, 1000, '2026-12-11')),
        );
        const otherFromYesterday = await d.forCompany(ctxA, (r) =>
          r.photos.create(photo(project.id, 1000, '2026-12-10')),
        );
        await d.forCompany(ctxA, (r) => r.photos.create(photo(other.id, 1000, '2026-12-10')));
        expect(ofYesterday?.diaryDate).toBe('2026-12-10');
        const ofDay = await d.forCompany(ctxA, (r) => r.photos.listForDay(project.id, '2026-12-10'));
        expect(ofDay.map((f) => f.id)).toEqual([otherFromYesterday!.id, ofYesterday!.id]);
        // The project list goes from the newest diary day to the oldest,
        // even if yesterday's photo was uploaded later.
        const list = await d.forCompany(ctxA, (r) => r.photos.list(project.id));
        expect(list.map((f) => f.id)).toEqual([ofToday!.id, otherFromYesterday!.id, ofYesterday!.id]);
      });

      it('moves the photo to another day, and another company cannot move it (issue 72)', async () => {
        const d = create();
        const { ctxA, ctxB, project } = await projectWithTwoCompanies(d);
        const f = await d.forCompany(ctxA, (r) => r.photos.create(photo(project.id, 1000, '2026-12-11')));
        expect(await d.forCompany(ctxB, (r) => r.photos.moveToDay(f!.id, '2026-12-01'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.moveToDay(f!.id, '2026-12-10'))).toBe(true);
        expect((await d.forCompany(ctxA, (r) => r.photos.find(f!.id)))?.diaryDate).toBe('2026-12-10');
        expect(await d.forCompany(ctxA, (r) => r.photos.listForDay(project.id, '2026-12-11'))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.photos.listForDay(project.id, '2026-12-10'))).toEqual([]);
        await d.forCompany(ctxA, (r) => r.photos.delete(f!.id));
        expect(await d.forCompany(ctxA, (r) => r.photos.moveToDay(f!.id, '2026-12-09'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.moveToDay('x', '2026-12-09'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.listForDay(project.id, "x' or '1'='1"))).toEqual([]);
      });

      it('a deleted photo disappears from the list and the lookup, and cannot be deleted twice', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const f = await d.forCompany(ctxA, (r) => r.photos.create(photo(project.id)));
        expect(await d.forCompany(ctxA, (r) => r.photos.delete(f!.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.photos.delete(f!.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.find(f!.id))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.photos.list(project.id))).toEqual([]);
      });

      it('the space used sums photo and thumbnail of the company, without the deleted ones', async () => {
        const d = create();
        const { ctxA, ctxB, project, other, projectOfB } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (r) => r.photos.usedSpace())).toBe(0);
        await d.forCompany(ctxA, (r) => r.photos.create(photo(project.id, 2000)));
        const remove = await d.forCompany(ctxA, (r) => r.photos.create(photo(other.id, 5000)));
        await d.forCompany(ctxA, (r) => r.photos.create(photo(other.id, 3000)));
        await d.forCompany(ctxB, (r) => r.photos.create(photo(projectOfB.id, 9000)));
        await d.forCompany(ctxA, (r) => r.photos.delete(remove!.id));
        expect(await d.forCompany(ctxA, (r) => r.photos.usedSpace())).toBe(2000 + 100 + 3000 + 100);
        expect(await d.forCompany(ctxB, (r) => r.photos.usedSpace())).toBe(9000 + 100);
      });

      it('does not store a photo in a project of another company or one that does not exist', async () => {
        const d = create();
        const { ctxA, projectOfB } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (r) => r.photos.create(photo(projectOfB.id)))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.photos.create(photo(randomUUID())))).toBeUndefined();
      });

      it('another company cannot see, find or delete the photo', async () => {
        const d = create();
        const { ctxA, ctxB, project } = await projectWithTwoCompanies(d);
        const f = await d.forCompany(ctxA, (r) => r.photos.create(photo(project.id)));
        expect(await d.forCompany(ctxB, (r) => r.photos.list(project.id))).toEqual([]);
        expect(await d.forCompany(ctxB, (r) => r.photos.find(f!.id))).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.photos.delete(f!.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.find(f!.id))).toBeDefined();
      });

      it('a repeated key is refused', async () => {
        const d = create();
        const { ctxA, project } = await projectWithTwoCompanies(d);
        const f = photo(project.id);
        await d.forCompany(ctxA, (r) => r.photos.create(f));
        await expect(d.forCompany(ctxA, (r) => r.photos.create(f))).rejects.toThrow();
        expect(await d.forCompany(ctxA, (r) => r.photos.list(project.id))).toHaveLength(1);
      });

      it('invalid ids come back empty without an error', async () => {
        const d = create();
        const { ctxA } = await projectWithTwoCompanies(d);
        expect(await d.forCompany(ctxA, (r) => r.photos.list('1 or 1=1'))).toEqual([]);
        expect(await d.forCompany(ctxA, (r) => r.photos.find("x' or '1'='1"))).toBeUndefined();
        expect(await d.forCompany(ctxA, (r) => r.photos.delete('x'))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.photos.create(photo('x')))).toBeUndefined();
      });
    });
    describe('project owner link', () => {
      const hash = () => createHash('sha256').update(randomBytes(32)).digest();
      const inDays = (n: number) => new Date(Date.now() + n * 86_400_000);
      const dayAgo = (n: number) =>
        new Date(Date.parse(`${todayInSaoPaulo()}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
      const expense = (projectId: string, extra: Partial<NewEntry> = {}): NewEntry => ({
        projectId: projectId,
        type: 'despesa',
        category: 'material',
        amountCents: 1_480_00,
        date: '2026-12-10',
        description: 'Cimento e areia',
        ...extra,
      });
      const day = (projectId: string, date: string): NewDiaryEntry => ({
        projectId: projectId,
        date,
        weather: 'sol',
        crewSize: 6,
        services: 'Concretagem da laje do 2º andar',
      });
      const photo = (projectId: string, diaryDateValue = todayInSaoPaulo()): NewPhoto => {
        const key = `f/${randomBytes(32).toString('base64url')}`;
        return {
          projectId: projectId,
          key: key,
          thumbnailKey: `${key}-m`,
          type: 'image/jpeg',
          thumbnailType: 'image/webp',
          size: 1000,
          thumbnailSize: 100,
          width: 1600,
          height: 1200,
          diaryDate: diaryDateValue,
        };
      };

      async function scenario(d: Data) {
        const a = newAccount();
        const b = newAccount();
        await d.createAccount(a);
        await d.createAccount(b);
        const ctxA = { companyId: a.companyId, userId: a.userId };
        const ctxB = { companyId: b.companyId, userId: b.userId };
        const project = await d.forCompany(ctxA, (r) =>
          r.projects.create({ name: 'Casa da Rua 7', startDate: '2026-09-02', address: 'Rua Secreta, 42' }),
        );
        const projectOfB = await d.forCompany(ctxB, (r) => r.projects.create({ name: 'Obra da B' }));
        return { a, ctxA, ctxB, project, projectOfB };
      }

      it('generates, shows the current one and revokes the previous one when generating another', async () => {
        const d = create();
        const { a, ctxA, project } = await scenario(d);
        const first = hash();
        const generated = await d.forCompany(ctxA, (r) =>
          r.ownerLinks.generate(project.id, first, inDays(90)),
        );
        expect(generated).toMatchObject({ projectId: project.id, createdByName: a.name });
        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.current(project.id))).toEqual(generated);

        const second = hash();
        const fresh = await d.forCompany(ctxA, (r) => r.ownerLinks.generate(project.id, second, inDays(30)));
        expect(fresh?.id).not.toBe(generated?.id);
        expect(await d.publicReader.projectForLink(first)).toBeUndefined();
        expect((await d.publicReader.projectForLink(second))?.project).toBe('Casa da Rua 7');

        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.revoke(project.id))).toBe(true);
        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.revoke(project.id))).toBe(false);
        expect(await d.forCompany(ctxA, (r) => r.ownerLinks.current(project.id))).toBeUndefined();
        expect(await d.publicReader.projectForLink(second)).toBeUndefined();
      });

      it('another company cannot see, generate or revoke the link', async () => {
        const d = create();
        const { ctxA, ctxB, project } = await scenario(d);
        const token = hash();
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(project.id, token, inDays(90)));
        expect(await d.forCompany(ctxB, (r) => r.ownerLinks.current(project.id))).toBeUndefined();
        expect(
          await d.forCompany(ctxB, (r) => r.ownerLinks.generate(project.id, hash(), inDays(90))),
        ).toBeUndefined();
        expect(await d.forCompany(ctxB, (r) => r.ownerLinks.revoke(project.id))).toBe(false);
        expect(await d.publicReader.projectForLink(token)).toBeDefined();
      });

      it('does not generate a link for an archived project, and archiving takes the link down', async () => {
        const d = create();
        const { ctxA, project } = await scenario(d);
        const token = hash();
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(project.id, token, inDays(90)));
        await d.forCompany(ctxA, (r) => r.projects.archive(project.id));
        expect(await d.publicReader.projectForLink(token)).toBeUndefined();
        expect(
          await d.forCompany(ctxA, (r) => r.ownerLinks.generate(project.id, hash(), inDays(90))),
        ).toBeUndefined();
      });

      it('the public page shows only the closed list, with total, % and diary', async () => {
        const d = create();
        const { a, ctxA, project } = await scenario(d);
        const token = hash();
        let yesterdayPhoto: Photo | undefined;
        const todayPhoto = await d.forCompany(ctxA, async (r) => {
          await r.entries.create(expense(project.id, { amountCents: 100_00 }));
          const remove = await r.entries.create(expense(project.id, { amountCents: 50_00 }));
          await r.entries.delete(remove!.id);
          await r.entries.create({
            ...expense(project.id),
            type: 'receita',
            category: 'parcela_caixa',
            amountCents: 9_000_00,
          });
          const [foundation] =
            (await r.stages.saveList(project.id, [
              { name: 'Fundação', weight: 60 },
              { name: 'Estrutura', weight: 40 },
            ])) ?? [];
          await r.stages.updateProgress(foundation!.id, 100);
          for (let n = 0; n < 11; n++) await r.diary.create(day(project.id, dayAgo(n)));
          // Who came (issue 73): the link shows only the role and how many, never the name.
          const todayValue = await r.diary.findByDate(project.id, dayAgo(0));
          const crew = await Promise.all(
            [
              { name: 'Joaquim Secreto', jobTitle: 'Pedreiro' },
              { name: 'Rita Secreta', jobTitle: 'Servente' },
              { name: 'Davi Secreto', jobTitle: 'Pedreiro' },
            ].map((p) => r.crew.create(p)),
          );
          await r.crew.saveAttendance(
            todayValue!.id,
            crew.map((p) => p.id),
          );
          // Yesterday's photo uploaded today (issue 72): it appears on yesterday's day, not today's.
          yesterdayPhoto = await r.photos.create(photo(project.id, dayAgo(1)));
          return r.photos.create(photo(project.id));
        });
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(project.id, token, inDays(90)));

        const page = await d.publicReader.projectForLink(token);
        expect(page).toMatchObject({
          project: 'Casa da Rua 7',
          company: 'Empresa de teste',
          startDate: '2026-09-02',
          percent: 60,
          totalSpentCents: 100_00,
          hasMoreDays: true,
        });
        expect(page?.updatedAt).toBeInstanceOf(Date);
        expect(page?.days).toHaveLength(10);
        expect(page?.days[0]).toEqual({
          date: dayAgo(0),
          weather: 'sol',
          crewSize: 6,
          services: 'Concretagem da laje do 2º andar',
          jobTitles: [
            { jobTitle: 'Pedreiro', count: 2 },
            { jobTitle: 'Servente', count: 1 },
          ],
          photos: [todayPhoto!.id],
        });
        expect(page?.days[1]?.photos).toEqual([yesterdayPhoto!.id]);
        expect(page?.days[1]?.jobTitles).toEqual([]);
        const json = JSON.stringify(page);
        for (const secret of ['Rua Secreta', 'Cimento', 'Secret', a.name, a.userId, project.id])
          expect(json).not.toContain(secret);

        const following = await d.publicReader.projectForLink(token, page!.days[9]!.date);
        expect(following?.days.map((x) => x.date)).toEqual([dayAgo(10)]);
        expect(following?.hasMoreDays).toBe(false);
      });

      it('a project without stages has no %, and a wrong or badly formatted token shows nothing', async () => {
        const d = create();
        const { ctxA, project } = await scenario(d);
        const token = hash();
        await d.forCompany(ctxA, (r) => r.ownerLinks.generate(project.id, token, inDays(90)));
        expect((await d.publicReader.projectForLink(token))?.percent).toBeNull();
        expect(await d.publicReader.projectForLink(hash())).toBeUndefined();
        expect(await d.publicReader.projectForLink(new Uint8Array(16))).toBeUndefined();
        expect(await d.publicReader.projectForLink(token, 'ontem')).toBeUndefined();
      });

      it("link photo: only a non-deleted photo of the link's project", async () => {
        const d = create();
        const { ctxA, ctxB, project, projectOfB } = await scenario(d);
        const token = hash();
        const { mine, erased } = await d.forCompany(ctxA, async (r) => {
          const mine = await r.photos.create(photo(project.id));
          const erased = await r.photos.create(photo(project.id));
          await r.photos.delete(erased!.id);
          await r.ownerLinks.generate(project.id, token, inDays(90));
          return { mine: mine!, erased: erased! };
        });
        const ofB = await d.forCompany(ctxB, (r) => r.photos.create(photo(projectOfB.id)));
        expect(await d.publicReader.photoForLink(token, mine.id)).toEqual({
          key: mine.key,
          type: mine.type,
          thumbnailKey: mine.thumbnailKey,
          thumbnailType: mine.thumbnailType,
        });
        expect(await d.publicReader.photoForLink(token, erased.id)).toBeUndefined();
        expect(await d.publicReader.photoForLink(token, ofB!.id)).toBeUndefined();
        expect(await d.publicReader.photoForLink(hash(), mine.id)).toBeUndefined();
        expect(await d.publicReader.photoForLink(token, 'nao-e-uuid')).toBeUndefined();
      });

      it('counts visits by key and deletes the old ones', async () => {
        const d = create();
        const key = `link:${randomUUID()}`;
        const since = new Date(Date.now() - 60_000);
        expect(await d.loginAttempts.recordAndCount(key, since)).toBe(1);
        expect(await d.loginAttempts.recordAndCount(key, since)).toBe(2);
        // Window that starts now: the earlier ones leave the count and the table.
        expect(await d.loginAttempts.recordAndCount(key, new Date(Date.now() + 1000))).toBe(0);
        expect((await d.loginAttempts.countSince([key], new Date(0)))[key]).toBe(1);
      });
    });

    describe('Pro billing (issue 79)', () => {
      const DAY = 24 * 60 * 60 * 1000;
      async function company(d: Data) {
        const c = newAccount();
        await d.createAccount(c);
        return { account: c, ctx: { companyId: c.companyId, userId: c.userId } };
      }
      const event = (e: Partial<BillingEvent>): BillingEvent => ({
        gateway: 'asaas',
        eventId: `evt_${randomUUID()}`,
        type: 'SUBSCRIPTION_CREATED',
        subscriptionId: null,
        checkoutId: null,
        customerId: null,
        change: {},
        ...e,
      });

      it('a new company has no billing data', async () => {
        const d = create();
        const { ctx } = await company(d);
        expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toEqual({
          cycle: null,
          paymentMethod: null,
          cardLast4: null,
          nextChargeAt: null,
          pendingChargeId: null,
          gateway: null,
          gatewaySubscriptionId: null,
        });
      });

      it('the webhook finds the company by the checkout, turns on the subscription and the same event changes nothing again', async () => {
        const d = create();
        const a = await company(d);
        const b = await company(d);
        const checkout = `chk_${randomUUID()}`;
        const subscription = `sub_${randomUUID()}`;
        await d.forCompany(a.ctx, (r) => r.subscription.startCheckout('asaas', checkout, true));
        const endValue = new Date(Date.now() + 14 * DAY);
        const created = event({
          checkoutId: checkout,
          subscriptionId: subscription,
          customerId: 'cus_teste',
          change: {
            plan: 'pro',
            status: 'teste',
            trialEndsAt: endValue,
            paidUntil: endValue,
            nextChargeAt: endValue,
            cycle: 'mensal',
            paymentMethod: 'cartao',
            cardLast4: '4242',
          },
        });
        expect(await d.billing.applyEvent(created)).toBe('aplicado');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toEqual({
          plan: 'pro',
          status: 'teste',
          trialEndsAt: endValue,
          paidUntil: endValue,
        });
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          cycle: 'mensal',
          paymentMethod: 'cartao',
          cardLast4: '4242',
          gateway: 'asaas',
          gatewaySubscriptionId: subscription,
        });
        // The other company does not change.
        expect(await d.forCompany(b.ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });

        // The same event again (Asaas delivers "at least once").
        expect(await d.billing.applyEvent({ ...created, change: { status: 'cancelada' } })).toBe('repetido');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({
          status: 'teste',
        });

        // The next event finds the company by the subscription, without checkout.
        const pending = event({
          type: 'PAYMENT_OVERDUE',
          subscriptionId: subscription,
          change: { status: 'atrasada', pendingChargeId: 'pay_1' },
        });
        expect(await d.billing.applyEvent(pending)).toBe('aplicado');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          pendingChargeId: 'pay_1',
        });
        expect(
          await d.billing.applyEvent(
            event({ subscriptionId: subscription, change: { pendingChargeId: null } }),
          ),
        ).toBe('aplicado');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          pendingChargeId: null,
        });
      });

      it('an unknown subscription or checkout event changes nobody', async () => {
        const d = create();
        const a = await company(d);
        const e = event({
          subscriptionId: 'sub_que_nao_existe',
          change: { plan: 'pro', status: 'ativa' },
        });
        expect(await d.billing.applyEvent(e)).toBe('sem_empresa');
        expect(await d.billing.applyEvent(e)).toBe('repetido');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
      });

      it('Pro trial with no card: 14 days ending on the last instant of day 14, only once, owner only', async () => {
        const d = create();
        const { ctx } = await company(d);
        const endValue = await d.forCompany(ctx, (r) => r.subscription.startTrial());
        expect(endValue.getTime()).toBe(trialEndsAt(new Date()).getTime());
        expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toEqual({
          plan: 'pro',
          status: 'teste',
          trialEndsAt: endValue,
          paidUntil: null,
        });
        expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
          cycle: null,
          paymentMethod: null,
          nextChargeAt: null,
        });
        await expect(d.forCompany(ctx, (r) => r.subscription.startTrial())).rejects.toBeInstanceOf(
          TrialAlreadyUsed,
        );
      });

      it('Pix subscription: links the gateway ids, the webhook then finds the company and PAYMENT_RECEIVED turns Pro on', async () => {
        const d = create();
        const a = await company(d);
        await d.forCompany(a.ctx, (r) => r.subscription.startTrial());
        const subscription = `sub_${randomUUID()}`;
        await d.forCompany(a.ctx, (r) =>
          r.subscription.linkPixSubscription('asaas', 'cus_teste', subscription, 'mensal'),
        );
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          cycle: 'mensal',
          paymentMethod: 'pix',
          gateway: 'asaas',
          gatewaySubscriptionId: subscription,
        });
        // Linking never changes the plan: the trial keeps running.
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({
          plan: 'pro',
          status: 'teste',
        });
        // A second link during the trial would overwrite the first one: refused.
        await expect(
          d.forCompany(a.ctx, (r) =>
            r.subscription.linkPixSubscription('asaas', 'cus_other', `sub_${randomUUID()}`, 'anual'),
          ),
        ).rejects.toBeInstanceOf(SubscriptionInOtherStatus);
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          gatewaySubscriptionId: subscription,
        });
        const paidUntil = new Date(Date.now() + 30 * DAY);
        expect(
          await d.billing.applyEvent(
            event({
              type: 'PAYMENT_RECEIVED',
              subscriptionId: subscription,
              change: {
                plan: 'pro',
                status: 'ativa',
                paidUntil,
                nextChargeAt: paidUntil,
                cycle: 'mensal',
                paymentMethod: 'pix',
                pendingChargeId: null,
              },
            }),
          ),
        ).toBe('aplicado');
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({
          plan: 'pro',
          status: 'ativa',
          paidUntil,
        });
        // With Pro running, a second Pix subscription is refused.
        await expect(
          d.forCompany(a.ctx, (r) =>
            r.subscription.linkPixSubscription('asaas', 'cus_2', `sub_${randomUUID()}`, 'anual'),
          ),
        ).rejects.toBeInstanceOf(SubscriptionInOtherStatus);
      });

      it('Pix link: after a trial that ended without payment, a new link replaces the old one', async () => {
        const d = create();
        const a = await company(d);
        await d.forCompany(a.ctx, (r) => r.subscription.startTrial());
        await d.forCompany(a.ctx, (r) =>
          r.subscription.linkPixSubscription('asaas', 'cus_old', `sub_${randomUUID()}`, 'mensal'),
        );
        const ended = new Date(Date.now() - 2 * DAY);
        await changeSubscription(d, a.account.companyId, {
          plan: 'pro',
          status: 'teste',
          trialEndsAt: ended,
          paidUntil: ended,
        });
        const next = `sub_${randomUUID()}`;
        await d.forCompany(a.ctx, (r) =>
          r.subscription.linkPixSubscription('asaas', 'cus_new', next, 'anual'),
        );
        expect(await d.forCompany(a.ctx, (r) => r.subscription.billing())).toMatchObject({
          gatewaySubscriptionId: next,
          cycle: 'anual',
        });
      });

      it('an event never pushes later or erases a trial end that is already set', async () => {
        const d = create();
        const { ctx } = await company(d);
        const endValue = await d.forCompany(ctx, (r) => r.subscription.startTrial());
        const checkoutId = `chk_${randomUUID()}`;
        await d.forCompany(ctx, (r) => r.subscription.startCheckout('asaas', checkoutId, false));
        const apply = (change: { trialEndsAt: Date | null }) =>
          d.billing.applyEvent({
            gateway: 'asaas',
            eventId: `evt_${randomUUID()}`,
            type: 'SUBSCRIPTION_CREATED',
            checkoutId,
            subscriptionId: null,
            customerId: null,
            change,
          });
        expect(await apply({ trialEndsAt: new Date(endValue.getTime() + 30 * DAY) })).toBe('aplicado');
        expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).trialEndsAt).toEqual(endValue);
        expect(await apply({ trialEndsAt: null })).toBe('aplicado');
        expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).trialEndsAt).toEqual(endValue);
        const earlier = new Date(endValue.getTime() - 2 * DAY);
        await apply({ trialEndsAt: earlier });
        expect((await d.forCompany(ctx, (r) => r.subscription.forCompany())).trialEndsAt).toEqual(earlier);
      });

      it('Pix trial: 14 days of Pro, only once; cancelling holds until the end of the trial', async () => {
        const d = create();
        const { ctx } = await company(d);
        const endValue = await d.forCompany(ctx, (r) => r.subscription.startPixTrial('anual'));
        expect(Math.round((endValue.getTime() - Date.now()) / DAY)).toBe(14);
        expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toEqual({
          plan: 'pro',
          status: 'teste',
          trialEndsAt: endValue,
          paidUntil: endValue,
        });
        expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
          cycle: 'anual',
          paymentMethod: 'pix',
          nextChargeAt: endValue,
        });
        await expect(d.forCompany(ctx, (r) => r.subscription.startPixTrial('mensal'))).rejects.toBeInstanceOf(
          TrialAlreadyUsed,
        );
        await expect(
          d.forCompany(ctx, (r) => r.subscription.startCheckout('asaas', `chk_${randomUUID()}`, true)),
        ).rejects.toBeInstanceOf(TrialAlreadyUsed);

        expect(await d.forCompany(ctx, (r) => r.subscription.cancel())).toEqual(endValue);
        expect(await d.forCompany(ctx, (r) => r.subscription.forCompany())).toMatchObject({
          status: 'cancelada',
          paidUntil: endValue,
        });
        expect(await d.forCompany(ctx, (r) => r.subscription.billing())).toMatchObject({
          nextChargeAt: null,
        });
        await expect(d.forCompany(ctx, (r) => r.subscription.cancel())).rejects.toBeInstanceOf(
          SubscriptionInOtherStatus,
        );
        // Subscribing again, without a trial, is still possible.
        await d.forCompany(ctx, (r) => r.subscription.startCheckout('asaas', `chk_${randomUUID()}`, false));
      });

      it('whoever is not the company owner cannot try, go to checkout or cancel', async () => {
        const d = create();
        const a = await company(d);
        const b = await company(d);
        const outside = { companyId: a.account.companyId, userId: b.account.userId };
        await expect(
          d.forCompany(outside, (r) => r.subscription.startPixTrial('mensal')),
        ).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
        await expect(
          d.forCompany(outside, (r) => r.subscription.startCheckout('asaas', `chk_${randomUUID()}`, true)),
        ).rejects.toBeInstanceOf(OnlyOwnerChangesPlan);
        await expect(d.forCompany(outside, (r) => r.subscription.cancel())).rejects.toBeInstanceOf(
          OnlyOwnerChangesPlan,
        );
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toMatchObject({ plan: 'free' });
      });

      it('on Free there is nothing to cancel', async () => {
        const d = create();
        const { ctx } = await company(d);
        await expect(d.forCompany(ctx, (r) => r.subscription.cancel())).rejects.toBeInstanceOf(
          SubscriptionInOtherStatus,
        );
      });
    });

    describe('plan', () => {
      const DAY = 24 * 60 * 60 * 1000;
      const proUntil = (days: number): Subscription => ({
        plan: 'pro',
        status: days > 0 ? 'ativa' : 'cancelada',
        trialEndsAt: null,
        paidUntil: new Date(Date.now() + days * DAY),
      });

      async function company(d: Data) {
        const c = newAccount();
        await d.createAccount(c);
        return { account: c, ctx: { companyId: c.companyId, userId: c.userId } };
      }

      it("a new company starts on Free and does not see another's subscription", async () => {
        const d = create();
        const a = await company(d);
        const b = await company(d);
        await changeSubscription(d, b.account.companyId, proUntil(30));
        expect(await d.forCompany(a.ctx, (r) => r.subscription.forCompany())).toEqual({
          plan: 'free',
          status: null,
          trialEndsAt: null,
          paidUntil: null,
        });
        expect(await d.forCompany(b.ctx, (r) => r.subscription.forCompany())).toMatchObject({
          plan: 'pro',
          status: 'ativa',
        });
      });

      it('whoever created the account is the owner, and has no role in another company', async () => {
        const d = create();
        const a = await company(d);
        const b = await company(d);
        expect(await d.forCompany(a.ctx, (r) => r.members.myRole())).toBe('dono');
        const inOther = { companyId: b.account.companyId, userId: a.account.userId };
        expect(await d.forCompany(inOther, (r) => r.members.myRole())).toBeUndefined();
      });

      it('on Free, the 4th active project is refused with PlanLimit', async () => {
        const d = create();
        const { ctx } = await company(d);
        for (const name of ['Casa 1', 'Casa 2', 'Casa 3'])
          await d.forCompany(ctx, (r) => r.projects.create({ name: name }));
        await expect(d.forCompany(ctx, (r) => r.projects.create({ name: 'Casa 4' }))).rejects.toBeInstanceOf(
          PlanLimit,
        );
        expect(await d.forCompany(ctx, (r) => r.projects.countActive())).toBe(3);
      });

      it('when Pro ends, a project beyond the 3rd becomes view only, and archiving stays free', async () => {
        const d = create();
        const { account, ctx } = await company(d);
        await changeSubscription(d, account.companyId, proUntil(30));
        const projects: Project[] = [];
        for (const name of ['Casa 1', 'Casa 2', 'Casa 3', 'Casa 4'])
          projects.push(await d.forCompany(ctx, (r) => r.projects.create({ name: name })));
        const wednesday = projects[3]!;
        const entry = await d.forCompany(ctx, (r) =>
          r.entries.create({
            projectId: wednesday.id,
            type: 'despesa',
            category: 'material',
            amountCents: 1000,
            date: '2026-12-01',
          }),
        );

        await changeSubscription(d, account.companyId, proUntil(-10));
        await expect(
          d.forCompany(ctx, (r) => r.projects.update(wednesday.id, { name: 'Outro nome' })),
        ).rejects.toBeInstanceOf(ReadOnlyProject);
        await expect(
          d.forCompany(ctx, (r) => r.entries.update(entry!.id, { amountCents: 2000 })),
        ).rejects.toBeInstanceOf(ReadOnlyProject);
        await expect(
          d.forCompany(ctx, (r) =>
            r.entries.create({
              projectId: wednesday.id,
              type: 'receita',
              category: 'outros',
              amountCents: 500,
              date: '2026-12-02',
            }),
          ),
        ).rejects.toBeInstanceOf(ReadOnlyProject);
        // The three oldest are still editable, and nothing was deleted.
        expect(
          await d.forCompany(ctx, (r) => r.projects.update(projects[0]!.id, { name: 'Casa 1b' })),
        ).toMatchObject({
          name: 'Casa 1b',
        });
        expect(await d.forCompany(ctx, (r) => r.entries.find(entry!.id))).toMatchObject({
          amountCents: 1000,
        });

        // Arquivar a 1ª libera a 4ª.
        expect(await d.forCompany(ctx, (r) => r.projects.archive(projects[0]!.id))).toBe(true);
        expect(
          await d.forCompany(ctx, (r) => r.projects.update(wednesday.id, { name: 'Casa 4b' })),
        ).toMatchObject({
          name: 'Casa 4b',
        });
      });
    });
  });
}
