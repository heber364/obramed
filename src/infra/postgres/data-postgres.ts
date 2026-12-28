import { sql, type Kysely } from 'kysely';
import type { Category, Stage, EntryFilter, Entry, Project, Session, User } from '@/domain/entities';
import type { Data, StagesRepository, NewAccount, CompanyRepositories } from '@/domain/repositories';
import { withCompany, withUser, type Trx } from './context';
import { filesRepository } from './files-postgres';
import {
  planErrors,
  billingRepository,
  subscriptionsRepository,
  membersRepository,
} from './subscriptions-postgres';
import { diaryRepository } from './diary-postgres';
import { crewRepository } from './crew-postgres';
import { publicReaderFor, ownerLinksRepository } from './owner-links-postgres';
import type { ObramedDatabase } from './types';
import { orderOfTotalsByStage } from '@/domain/rules/expense-by-stage';

// Postgres adapter (Kysely) for the ports in src/domain/repositories.ts.
// Together with the other files in this folder, it is the only place that knows SQL.

export function createPostgresData(db: Kysely<ObramedDatabase>): Data {
  return {
    users: {
      async findByEmail(email): Promise<User | undefined> {
        const row = await db
          .selectFrom('users')
          .select(['id', 'email', 'name', 'password_hash', 'email_verified_at'])
          .where('email', '=', email)
          .executeTakeFirst();
        return row && toUser(row);
      },
      async findById(id): Promise<User | undefined> {
        const row = await db
          .selectFrom('users')
          .select(['id', 'email', 'name', 'password_hash', 'email_verified_at'])
          .where('id', '=', id)
          .executeTakeFirst();
        return row && toUser(row);
      },
      async markEmailVerified(userId, at) {
        await db.updateTable('users').set({ email_verified_at: at }).where('id', '=', userId).execute();
      },
      async resetPassword(userId, passwordHash, at) {
        await db
          .updateTable('users')
          .set((eb) => ({
            password_hash: passwordHash,
            email_verified_at: eb.fn.coalesce('email_verified_at', eb.val(at)),
          }))
          .where('id', '=', userId)
          .execute();
      },
    },

    sessions: {
      async create(s) {
        await db
          .insertInto('sessions')
          .values({
            id_hash: s.idHash,
            user_id: s.userId,
            company_id: s.companyId,
            expires_at: s.expiresAt,
          })
          .execute();
      },
      async find(idHash): Promise<Session | undefined> {
        const row = await db
          .selectFrom('sessions')
          .select(['id_hash', 'user_id', 'company_id', 'expires_at'])
          .where('id_hash', '=', idHash)
          .executeTakeFirst();
        return (
          row && {
            idHash: row.id_hash,
            userId: row.user_id,
            companyId: row.company_id,
            expiresAt: new Date(row.expires_at),
          }
        );
      },
      async remove(idHash) {
        await db.deleteFrom('sessions').where('id_hash', '=', idHash).execute();
      },
      async removeAllOfUser(userId) {
        await db.deleteFrom('sessions').where('user_id', '=', userId).execute();
      },
    },

    loginAttempts: {
      async countSince(keys, since) {
        const counts: Record<string, number> = Object.fromEntries(keys.map((c) => [c, 0]));
        if (keys.length === 0) return counts;
        const rows = await db
          .selectFrom('login_attempts')
          .select(['key', (eb) => eb.fn.countAll<string>().as('total')])
          .where('key', 'in', keys)
          .where('created_at', '>', since)
          .groupBy('key')
          .execute();
        for (const l of rows) counts[l.key] = Number(l.total);
        return counts;
      },
      async record(keys) {
        if (keys.length === 0) return;
        await db
          .insertInto('login_attempts')
          .values(keys.map((key) => ({ key })))
          .execute();
      },
      async clear(key) {
        await db.deleteFrom('login_attempts').where('key', '=', key).execute();
      },
      async recordAndCount(key, since) {
        return db.transaction().execute(async (trx) => {
          await trx
            .deleteFrom('login_attempts')
            .where('key', '=', key)
            .where('created_at', '<=', since)
            .execute();
          await trx.insertInto('login_attempts').values({ key }).execute();
          const row = await trx
            .selectFrom('login_attempts')
            .select((eb) => eb.fn.countAll<string>().as('total'))
            .where('key', '=', key)
            .where('created_at', '>', since)
            .executeTakeFirstOrThrow();
          return Number(row.total);
        });
      },
    },
    emailCodes: {
      async issue(code, now) {
        await db.transaction().execute(async (trx) => {
          await trx
            .updateTable('email_codes')
            .set({ used_at: now })
            .where('user_id', '=', code.userId)
            .where('purpose', '=', code.purpose)
            .where('used_at', 'is', null)
            .execute();
          await trx.deleteFrom('email_codes').where('expires_at', '<', now).execute();
          await trx
            .insertInto('email_codes')
            .values({
              id: code.id,
              user_id: code.userId,
              purpose: code.purpose,
              code_hash: code.codeHash,
              expires_at: code.expiresAt,
              created_at: now,
            })
            .execute();
        });
      },
      async findActive(userId, purpose, now) {
        const row = await db
          .selectFrom('email_codes')
          .selectAll()
          .where('user_id', '=', userId)
          .where('purpose', '=', purpose)
          .where('used_at', 'is', null)
          .where('expires_at', '>', now)
          .orderBy('created_at', 'desc')
          .executeTakeFirst();
        return (
          row && {
            id: row.id,
            userId: row.user_id,
            purpose: row.purpose,
            codeHash: row.code_hash,
            expiresAt: new Date(row.expires_at),
            attempts: row.attempts,
            createdAt: new Date(row.created_at),
          }
        );
      },
      async addAttempt(id, max) {
        // One atomic update: parallel requests cannot go past the limit.
        const row = await db
          .updateTable('email_codes')
          .set((eb) => ({ attempts: eb('attempts', '+', 1) }))
          .where('id', '=', id)
          .where('attempts', '<', max)
          .returning('attempts')
          .executeTakeFirst();
        return row?.attempts ?? max;
      },
      async use(id, now) {
        const row = await db
          .updateTable('email_codes')
          .set({ used_at: now })
          .where('id', '=', id)
          .where('used_at', 'is', null)
          .returning('id')
          .executeTakeFirst();
        return row !== undefined;
      },
    },
    publicReader: publicReaderFor(db),
    billing: billingRepository(db),

    async createAccount(c: NewAccount) {
      try {
        await withCompany(
          { companyId: c.companyId, userId: c.userId },
          async (trx) => {
            await trx
              .insertInto('users')
              .values({ id: c.userId, email: c.email, name: c.name, password_hash: c.passwordHash })
              .execute();
            await trx.insertInto('companies').values({ id: c.companyId, name: c.companyName }).execute();
            await trx
              .insertInto('members')
              .values({ company_id: c.companyId, user_id: c.userId, role: 'dono' })
              .execute();
          },
          db,
        );
        return 'criada';
      } catch (error) {
        // 23505 = unique violation: the email already has an account.
        if ((error as { code?: string }).code === '23505') return 'email_em_uso';
        throw error;
      }
    },

    async companiesOfUser(userId) {
      const rows = await withUser(
        userId,
        (trx) =>
          trx
            .selectFrom('members')
            .select('company_id')
            .where('user_id', '=', userId)
            .orderBy('created_at')
            .execute(),
        db,
      );
      return rows.map((l) => l.company_id);
    },

    async forCompany(ctx, fn) {
      try {
        return await withCompany(ctx, (trx) => fn(companyRepositories(trx, ctx.companyId, ctx.userId)), db);
      } catch (error) {
        // Outside the transaction: after an error, Postgres accepts nothing else in it.
        throw planErrors(error);
      }
    },
  };
}

function companyRepositories(trx: Trx, companyId: string, userId: string): CompanyRepositories {
  // The company_id filter here is the second layer. The first is RLS, which blocks
  // even if this WHERE is forgotten. Together they keep the adapter correct even on
  // a database without RLS.
  function selectProjects() {
    return trx
      .selectFrom('projects')
      .leftJoin('users', 'users.id', 'projects.created_by')
      .select([
        'projects.id',
        'projects.company_id',
        'projects.name',
        'projects.address',
        sql<string | null>`to_char(projects.start_date, 'YYYY-MM-DD')`.as('start_date'),
        'projects.budget_cents',
        'projects.created_by',
        'users.name as criada_por_nome',
        'projects.created_at',
        'projects.archived_at',
      ])
      .where('projects.company_id', '=', companyId);
  }

  async function find(id: string): Promise<Project | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await selectProjects().where('projects.id', '=', id).executeTakeFirst();
    return row && toProject(row);
  }

  function selectEntries() {
    return (
      trx
        .selectFrom('entries')
        .leftJoin('users as criador', 'criador.id', 'entries.created_by')
        .leftJoin('users as alterador', 'alterador.id', 'entries.updated_by')
        // An archived stage keeps its name: the expense does not lose its stage (issue 105).
        .leftJoin('stages as etapa', (j) =>
          j.onRef('etapa.id', '=', 'entries.stage_id').onRef('etapa.company_id', '=', 'entries.company_id'),
        )
        .select([
          'entries.id',
          'entries.company_id',
          'entries.project_id',
          'entries.kind',
          'entries.category',
          'entries.amount_cents',
          sql<string>`to_char(entries.entry_date, 'YYYY-MM-DD')`.as('data'),
          'entries.description',
          'entries.stage_id',
          'etapa.name as etapa_nome',
          'entries.created_by',
          'criador.name as criado_por_nome',
          'entries.created_at',
          'entries.updated_by',
          'alterador.name as alterado_por_nome',
          'entries.updated_at',
        ])
        .where('entries.company_id', '=', companyId)
        .where('entries.deleted_at', 'is', null)
    );
  }

  async function findEntry(id: string): Promise<Entry | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await selectEntries().where('entries.id', '=', id).executeTakeFirst();
    return row && toEntry(row);
  }

  /**
   * Does the stage belong to the project (active or archived)? The composite foreign
   * key from 0012 would also block it, but the error would abort the whole transaction.
   */
  async function stageBelongsToProject(stageId: string, projectId: string): Promise<boolean> {
    if (!UUID.test(stageId)) return false;
    const stage = await trx
      .selectFrom('stages')
      .select('id')
      .where('id', '=', stageId)
      .where('project_id', '=', projectId)
      .where('company_id', '=', companyId)
      .executeTakeFirst();
    return stage !== undefined;
  }

  return {
    projects: {
      async list(): Promise<Project[]> {
        const rows = await selectProjects().orderBy('projects.created_at', 'desc').execute();
        return rows.map(toProject);
      },
      async listActive(): Promise<Project[]> {
        const rows = await selectProjects()
          .where('projects.archived_at', 'is', null)
          .orderBy('projects.created_at', 'desc')
          .execute();
        return rows.map(toProject);
      },
      async countActive(): Promise<number> {
        const r = await trx
          .selectFrom('projects')
          .select((eb) => eb.fn.countAll<string>().as('total'))
          .where('company_id', '=', companyId)
          .where('archived_at', 'is', null)
          .executeTakeFirstOrThrow();
        return Number(r.total);
      },
      find: find,
      async create(d): Promise<Project> {
        const { id } = await trx
          .insertInto('projects')
          .values({
            company_id: companyId,
            name: d.name,
            address: d.address ?? null,
            start_date: d.startDate ?? null,
            budget_cents: d.plannedValueCents ?? null,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        const project = await find(id);
        if (!project) throw new Error('obra criada não encontrada');
        return project;
      },
      async update(id, d): Promise<Project | undefined> {
        if (!UUID.test(id)) return undefined;
        const changes = {
          ...(d.name !== undefined && { name: d.name }),
          ...(d.address !== undefined && { address: d.address }),
          ...(d.startDate !== undefined && { start_date: d.startDate }),
          ...(d.plannedValueCents !== undefined && { budget_cents: d.plannedValueCents }),
        };
        if (Object.keys(changes).length > 0) {
          const r = await trx
            .updateTable('projects')
            .set(changes)
            .where('id', '=', id)
            .where('company_id', '=', companyId)
            .executeTakeFirst();
          if (r.numUpdatedRows === 0n) return undefined;
        }
        return find(id);
      },
      async archive(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('projects')
          .set({ archived_at: sql<Date>`now()` })
          .where('id', '=', id)
          .where('company_id', '=', companyId)
          .where('archived_at', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
    },

    entries: {
      async list(filter): Promise<Entry[]> {
        if (!UUID.test(filter.projectId)) return [];
        const rows = await selectEntries()
          .where(filterCondition(filter))
          .orderBy('entries.entry_date', 'desc')
          .orderBy('entries.created_at', 'desc')
          .execute();
        return rows.map(toEntry);
      },
      find: findEntry,
      async create(d): Promise<Entry | undefined> {
        // Check the project before writing. The composite foreign key would also
        // block it, but the error would abort the whole transaction.
        if (!UUID.test(d.projectId)) return undefined;
        const project = await trx
          .selectFrom('projects')
          .select('id')
          .where('id', '=', d.projectId)
          .where('company_id', '=', companyId)
          .executeTakeFirst();
        if (!project) return undefined;
        const stageId = d.stageId ?? null;
        if (stageId !== null && !(await stageBelongsToProject(stageId, d.projectId))) return undefined;
        const { id } = await trx
          .insertInto('entries')
          .values({
            company_id: companyId,
            project_id: d.projectId,
            kind: d.type,
            category: d.category,
            amount_cents: d.amountCents,
            entry_date: d.date,
            description: d.description ?? null,
            stage_id: stageId,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        return findEntry(id);
      },
      async update(id, d): Promise<Entry | undefined> {
        if (!UUID.test(id)) return undefined;
        if (d.stageId !== undefined && d.stageId !== null) {
          const current = await findEntry(id);
          if (!current || !(await stageBelongsToProject(d.stageId, current.projectId))) return undefined;
        }
        const changes = {
          ...(d.type !== undefined && { kind: d.type }),
          ...(d.category !== undefined && { category: d.category }),
          ...(d.amountCents !== undefined && { amount_cents: d.amountCents }),
          ...(d.date !== undefined && { entry_date: d.date }),
          ...(d.description !== undefined && { description: d.description }),
          ...(d.stageId !== undefined && { stage_id: d.stageId }),
        };
        if (Object.keys(changes).length === 0) return findEntry(id);
        const r = await trx
          .updateTable('entries')
          .set({ ...changes, updated_by: sql<string>`current_user_id()`, updated_at: sql<Date>`now()` })
          .where('id', '=', id)
          .where('company_id', '=', companyId)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();
        if (r.numUpdatedRows === 0n) return undefined;
        return findEntry(id);
      },
      async delete(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('entries')
          .set({ deleted_by: sql<string>`current_user_id()`, deleted_at: sql<Date>`now()` })
          .where('id', '=', id)
          .where('company_id', '=', companyId)
          .where('deleted_at', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
      async totalsByCategory(filter) {
        if (!UUID.test(filter.projectId)) return [];
        const rows = await trx
          .selectFrom('entries')
          .select((eb) => [
            'entries.kind',
            'entries.category',
            eb.fn.countAll<string>().as('quantidade'),
            eb.fn.sum<string>('entries.amount_cents').as('total'),
          ])
          .where('entries.company_id', '=', companyId)
          .where('entries.deleted_at', 'is', null)
          .where(filterCondition(filter))
          .groupBy(['entries.kind', 'entries.category'])
          .orderBy('entries.kind')
          .orderBy('entries.category')
          .execute();
        return rows.map((l) => ({
          type: l.kind,
          category: l.category as Category,
          count: Number(l.quantidade),
          totalCents: Number(l.total),
        }));
      },
      async totalsByStage(filter) {
        if (!UUID.test(filter.projectId)) return [];
        const rows = await trx
          .selectFrom('entries')
          .leftJoin('stages as etapa', (j) =>
            j.onRef('etapa.id', '=', 'entries.stage_id').onRef('etapa.company_id', '=', 'entries.company_id'),
          )
          .select((eb) => [
            'entries.stage_id',
            'etapa.name',
            'etapa.position',
            'etapa.archived_at',
            eb.fn.countAll<string>().as('quantidade'),
            eb.fn.sum<string>('entries.amount_cents').as('total'),
          ])
          .where('entries.company_id', '=', companyId)
          .where('entries.deleted_at', 'is', null)
          .where(filterCondition({ ...filter, type: 'despesa' }))
          .groupBy(['entries.stage_id', 'etapa.name', 'etapa.position', 'etapa.archived_at'])
          .execute();
        return rows
          .map((l) => ({
            stageId: l.stage_id,
            name: l.name,
            position: l.position,
            archived: l.archived_at !== null,
            count: Number(l.quantidade),
            totalCents: Number(l.total),
          }))
          .sort(orderOfTotalsByStage);
      },
      async lastExpenseStage(projectId) {
        if (!UUID.test(projectId)) return null;
        const last = await trx
          .selectFrom('entries')
          .leftJoin('stages as etapa', (j) =>
            j.onRef('etapa.id', '=', 'entries.stage_id').onRef('etapa.company_id', '=', 'entries.company_id'),
          )
          .select(['entries.stage_id', 'etapa.archived_at'])
          .where('entries.company_id', '=', companyId)
          .where('entries.project_id', '=', projectId)
          .where('entries.kind', '=', 'despesa')
          .where('entries.deleted_at', 'is', null)
          .orderBy('entries.created_at', 'desc')
          .limit(1)
          .executeTakeFirst();
        if (!last || last.archived_at !== null) return null;
        return last.stage_id;
      },
    },
    stages: stagesRepository(trx, companyId),
    diary: diaryRepository(trx, companyId),
    crew: crewRepository(trx, companyId),
    photos: filesRepository(trx, companyId),
    ownerLinks: ownerLinksRepository(trx, companyId),
    subscription: subscriptionsRepository(trx, companyId),
    members: membersRepository(trx, companyId, userId),
  };
}

function stagesRepository(trx: Trx, companyId: string): StagesRepository {
  function selectStages() {
    return trx
      .selectFrom('stages')
      .leftJoin('users as alterador', 'alterador.id', 'stages.updated_by')
      .select([
        'stages.id',
        'stages.company_id',
        'stages.project_id',
        'stages.name',
        'stages.position',
        'stages.weight',
        'stages.percent_done',
        'stages.updated_by',
        'alterador.name as alterado_por_nome',
        'stages.updated_at',
      ])
      .where('stages.company_id', '=', companyId)
      .where('stages.archived_at', 'is', null);
  }

  async function list(projectId: string): Promise<Stage[]> {
    if (!UUID.test(projectId)) return [];
    const rows = await selectStages()
      .where('stages.project_id', '=', projectId)
      .orderBy('stages.position')
      .orderBy('stages.created_at')
      .execute();
    return rows.map(toStage);
  }

  async function find(id: string): Promise<Stage | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await selectStages().where('stages.id', '=', id).executeTakeFirst();
    return row && toStage(row);
  }

  return {
    list: list,
    find: find,
    async saveList(projectId, items) {
      if (!UUID.test(projectId)) return undefined;
      const project = await trx
        .selectFrom('projects')
        .select('id')
        .where('id', '=', projectId)
        .where('company_id', '=', companyId)
        .executeTakeFirst();
      if (!project) return undefined;

      // Lock the project's stages until the end of the transaction: two people saving
      // the list at the same time run one after the other.
      const existing = await trx
        .selectFrom('stages')
        .select(['id', 'name', 'weight', 'position'])
        .where('project_id', '=', projectId)
        .where('company_id', '=', companyId)
        .where('archived_at', 'is', null)
        .forUpdate()
        .execute();
      const byId = new Map(existing.map((e) => [e.id, e] as const));

      // Check everything before changing anything.
      const kept = items.flatMap((e) => (e.id === undefined ? [] : [e.id]));
      if (new Set(kept).size !== kept.length) return undefined;
      if (kept.some((id) => !byId.has(id))) return undefined;

      const removed = existing.map((e) => e.id).filter((id) => !kept.includes(id));
      if (removed.length > 0) {
        await trx
          .updateTable('stages')
          .set({ archived_by: sql<string>`current_user_id()`, archived_at: sql<Date>`now()` })
          .where('company_id', '=', companyId)
          .where('id', 'in', removed)
          .execute();
      }

      for (const [order, e] of items.entries()) {
        const current = e.id === undefined ? undefined : byId.get(e.id);
        if (!current) {
          await trx
            .insertInto('stages')
            .values({
              company_id: companyId,
              project_id: projectId,
              name: e.name,
              position: order,
              weight: e.weight,
            })
            .execute();
        } else if (current.name !== e.name || current.weight !== e.weight || current.position !== order) {
          await trx
            .updateTable('stages')
            .set({
              name: e.name,
              weight: e.weight,
              position: order,
              updated_by: sql<string>`current_user_id()`,
              updated_at: sql<Date>`now()`,
            })
            .where('id', '=', current.id)
            .where('company_id', '=', companyId)
            .execute();
        }
      }
      return list(projectId);
    },

    async updateProgress(id, percent, expected) {
      if (!UUID.test(id)) return undefined;
      // "for update": reading the previous value and writing stay together, with no
      // one else changing the stage in between.
      const before = await trx
        .selectFrom('stages')
        .select('percent_done')
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .where('archived_at', 'is', null)
        .forUpdate()
        .executeTakeFirst();
      if (!before) return undefined;
      const previousPercent = before.percent_done;

      if ((expected === undefined || expected === previousPercent) && previousPercent !== percent) {
        await trx
          .updateTable('stages')
          .set({
            percent_done: percent,
            updated_by: sql<string>`current_user_id()`,
            updated_at: sql<Date>`now()`,
          })
          .where('id', '=', id)
          .where('company_id', '=', companyId)
          .execute();
        await trx
          .insertInto('stage_history')
          .values({ company_id: companyId, stage_id: id, from_percent: previousPercent, to_percent: percent })
          .execute();
      }

      const stage = await find(id);
      if (!stage) return undefined;
      const status =
        expected !== undefined && expected !== previousPercent
          ? 'mudou_antes'
          : previousPercent === percent
            ? 'sem_mudanca'
            : 'salvo';
      return { status: status, stage: stage };
    },

    async history(stageId) {
      if (!UUID.test(stageId)) return [];
      const rows = await trx
        .selectFrom('stage_history')
        .leftJoin('users', 'users.id', 'stage_history.created_by')
        .select([
          'stage_history.id',
          'stage_history.stage_id',
          'stage_history.from_percent',
          'stage_history.to_percent',
          'stage_history.created_by',
          'users.name as criado_por_nome',
          'stage_history.created_at',
        ])
        .where('stage_history.company_id', '=', companyId)
        .where('stage_history.stage_id', '=', stageId)
        .orderBy('stage_history.created_at', 'desc')
        .execute();
      return rows.map((l) => ({
        id: l.id,
        stageId: l.stage_id,
        from: l.from_percent,
        to: l.to_percent,
        createdBy: l.created_by,
        createdByName: l.criado_por_nome,
        createdAt: new Date(l.created_at),
      }));
    },
  };
}

// Project, period, type and category, for the list and the totals. Every value goes
// as a parameter; nothing from the filter enters the SQL text.
function filterCondition(filter: EntryFilter) {
  const parts = [sql`entries.project_id = ${filter.projectId}`];
  if (filter.from !== undefined) parts.push(sql`entries.entry_date >= ${filter.from}`);
  if (filter.to !== undefined) parts.push(sql`entries.entry_date <= ${filter.to}`);
  if (filter.type !== undefined) parts.push(sql`entries.kind = ${filter.type}`);
  if (filter.category !== undefined) parts.push(sql`entries.category = ${filter.category}`);
  return sql<boolean>`${sql.join(parts, sql` and `)}`;
}

// Ids come from the URL and forms: a text that is not a uuid would make Postgres
// throw a syntax error. We treat it as "does not exist".
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ProjectRow {
  id: string;
  company_id: string;
  name: string;
  address: string | null;
  start_date: string | null;
  budget_cents: string | null;
  created_by: string | null;
  criada_por_nome: string | null;
  created_at: Date;
  archived_at: Date | null;
}

function toProject(l: ProjectRow): Project {
  return {
    id: l.id,
    companyId: l.company_id,
    name: l.name,
    address: l.address,
    startDate: l.start_date,
    plannedValueCents: l.budget_cents === null ? null : Number(l.budget_cents),
    createdBy: l.created_by,
    createdByName: l.criada_por_nome,
    createdAt: new Date(l.created_at),
    archivedAt: l.archived_at === null ? null : new Date(l.archived_at),
  };
}

interface EntryRow {
  id: string;
  company_id: string;
  project_id: string;
  kind: 'despesa' | 'receita';
  category: string;
  amount_cents: string;
  data: string;
  description: string | null;
  stage_id: string | null;
  etapa_nome: string | null;
  created_by: string | null;
  criado_por_nome: string | null;
  created_at: Date;
  updated_by: string | null;
  alterado_por_nome: string | null;
  updated_at: Date | null;
}

function toEntry(l: EntryRow): Entry {
  return {
    id: l.id,
    companyId: l.company_id,
    projectId: l.project_id,
    type: l.kind,
    // The database only accepts the categories of the type (check in migration 0003).
    category: l.category as Category,
    amountCents: Number(l.amount_cents),
    date: l.data,
    description: l.description,
    stageId: l.stage_id,
    stageName: l.stage_id === null ? null : l.etapa_nome,
    createdBy: l.created_by,
    createdByName: l.criado_por_nome,
    createdAt: new Date(l.created_at),
    updatedBy: l.updated_by,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.updated_at === null ? null : new Date(l.updated_at),
  };
}

interface StageRow {
  id: string;
  company_id: string;
  project_id: string;
  name: string;
  position: number;
  weight: number;
  percent_done: number;
  updated_by: string | null;
  alterado_por_nome: string | null;
  updated_at: Date | null;
}

function toStage(l: StageRow): Stage {
  return {
    id: l.id,
    companyId: l.company_id,
    projectId: l.project_id,
    name: l.name,
    position: l.position,
    weight: l.weight,
    percentComplete: l.percent_done,
    updatedBy: l.updated_by,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.updated_at === null ? null : new Date(l.updated_at),
  };
}

// Used in tests to check that the context does not leak between transactions.
export async function currentCompanyOutsideTransaction(db: Kysely<ObramedDatabase>): Promise<string | null> {
  const r = await sql<{ empresa: string | null }>`select current_company_id() as empresa`.execute(db);
  return r.rows[0]?.empresa ?? null;
}

function toUser(row: {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  email_verified_at: Date | null;
}): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    emailVerifiedAt: row.email_verified_at ? new Date(row.email_verified_at) : null,
  };
}
