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
          .selectFrom('usuarios')
          .select(['id', 'email', 'nome', 'senha_hash', 'email_verified_at'])
          .where('email', '=', email)
          .executeTakeFirst();
        return row && toUser(row);
      },
      async findById(id): Promise<User | undefined> {
        const row = await db
          .selectFrom('usuarios')
          .select(['id', 'email', 'nome', 'senha_hash', 'email_verified_at'])
          .where('id', '=', id)
          .executeTakeFirst();
        return row && toUser(row);
      },
      async markEmailVerified(userId, at) {
        await db.updateTable('usuarios').set({ email_verified_at: at }).where('id', '=', userId).execute();
      },
      async resetPassword(userId, passwordHash, at) {
        await db
          .updateTable('usuarios')
          .set((eb) => ({
            senha_hash: passwordHash,
            email_verified_at: eb.fn.coalesce('email_verified_at', eb.val(at)),
          }))
          .where('id', '=', userId)
          .execute();
      },
    },

    sessions: {
      async create(s) {
        await db
          .insertInto('sessoes')
          .values({
            id_hash: s.idHash,
            usuario_id: s.userId,
            empresa_id: s.companyId,
            expira_em: s.expiresAt,
          })
          .execute();
      },
      async find(idHash): Promise<Session | undefined> {
        const row = await db
          .selectFrom('sessoes')
          .select(['id_hash', 'usuario_id', 'empresa_id', 'expira_em'])
          .where('id_hash', '=', idHash)
          .executeTakeFirst();
        return (
          row && {
            idHash: row.id_hash,
            userId: row.usuario_id,
            companyId: row.empresa_id,
            expiresAt: new Date(row.expira_em),
          }
        );
      },
      async remove(idHash) {
        await db.deleteFrom('sessoes').where('id_hash', '=', idHash).execute();
      },
      async removeAllOfUser(userId) {
        await db.deleteFrom('sessoes').where('usuario_id', '=', userId).execute();
      },
    },

    loginAttempts: {
      async countSince(keys, since) {
        const counts: Record<string, number> = Object.fromEntries(keys.map((c) => [c, 0]));
        if (keys.length === 0) return counts;
        const rows = await db
          .selectFrom('tentativas_login')
          .select(['chave', (eb) => eb.fn.countAll<string>().as('total')])
          .where('chave', 'in', keys)
          .where('criado_em', '>', since)
          .groupBy('chave')
          .execute();
        for (const l of rows) counts[l.chave] = Number(l.total);
        return counts;
      },
      async record(keys) {
        if (keys.length === 0) return;
        await db
          .insertInto('tentativas_login')
          .values(keys.map((key) => ({ chave: key })))
          .execute();
      },
      async clear(key) {
        await db.deleteFrom('tentativas_login').where('chave', '=', key).execute();
      },
      async recordAndCount(key, since) {
        return db.transaction().execute(async (trx) => {
          await trx
            .deleteFrom('tentativas_login')
            .where('chave', '=', key)
            .where('criado_em', '<=', since)
            .execute();
          await trx.insertInto('tentativas_login').values({ chave: key }).execute();
          const row = await trx
            .selectFrom('tentativas_login')
            .select((eb) => eb.fn.countAll<string>().as('total'))
            .where('chave', '=', key)
            .where('criado_em', '>', since)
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
              .insertInto('usuarios')
              .values({ id: c.userId, email: c.email, nome: c.name, senha_hash: c.passwordHash })
              .execute();
            await trx.insertInto('empresas').values({ id: c.companyId, nome: c.companyName }).execute();
            await trx
              .insertInto('membros')
              .values({ empresa_id: c.companyId, usuario_id: c.userId, papel: 'dono' })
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
            .selectFrom('membros')
            .select('empresa_id')
            .where('usuario_id', '=', userId)
            .orderBy('criado_em')
            .execute(),
        db,
      );
      return rows.map((l) => l.empresa_id);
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
  // The empresa_id filter here is the second layer. The first is RLS, which blocks
  // even if this WHERE is forgotten. Together they keep the adapter correct even on
  // a database without RLS.
  function selectProjects() {
    return trx
      .selectFrom('obras')
      .leftJoin('usuarios', 'usuarios.id', 'obras.criada_por')
      .select([
        'obras.id',
        'obras.empresa_id',
        'obras.nome',
        'obras.endereco',
        sql<string | null>`to_char(obras.inicio, 'YYYY-MM-DD')`.as('inicio'),
        'obras.valor_previsto_centavos',
        'obras.criada_por',
        'usuarios.nome as criada_por_nome',
        'obras.criado_em',
        'obras.arquivada_em',
      ])
      .where('obras.empresa_id', '=', companyId);
  }

  async function find(id: string): Promise<Project | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await selectProjects().where('obras.id', '=', id).executeTakeFirst();
    return row && toProject(row);
  }

  function selectEntries() {
    return (
      trx
        .selectFrom('lancamentos')
        .leftJoin('usuarios as criador', 'criador.id', 'lancamentos.criado_por')
        .leftJoin('usuarios as alterador', 'alterador.id', 'lancamentos.alterado_por')
        // An archived stage keeps its name: the expense does not lose its stage (issue 105).
        .leftJoin('etapas as etapa', (j) =>
          j
            .onRef('etapa.id', '=', 'lancamentos.etapa_id')
            .onRef('etapa.empresa_id', '=', 'lancamentos.empresa_id'),
        )
        .select([
          'lancamentos.id',
          'lancamentos.empresa_id',
          'lancamentos.obra_id',
          'lancamentos.tipo',
          'lancamentos.categoria',
          'lancamentos.valor_centavos',
          sql<string>`to_char(lancamentos.data, 'YYYY-MM-DD')`.as('data'),
          'lancamentos.descricao',
          'lancamentos.etapa_id',
          'etapa.nome as etapa_nome',
          'lancamentos.criado_por',
          'criador.nome as criado_por_nome',
          'lancamentos.criado_em',
          'lancamentos.alterado_por',
          'alterador.nome as alterado_por_nome',
          'lancamentos.alterado_em',
        ])
        .where('lancamentos.empresa_id', '=', companyId)
        .where('lancamentos.excluido_em', 'is', null)
    );
  }

  async function findEntry(id: string): Promise<Entry | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await selectEntries().where('lancamentos.id', '=', id).executeTakeFirst();
    return row && toEntry(row);
  }

  /**
   * Does the stage belong to the project (active or archived)? The composite foreign
   * key from 0012 would also block it, but the error would abort the whole transaction.
   */
  async function stageBelongsToProject(stageId: string, projectId: string): Promise<boolean> {
    if (!UUID.test(stageId)) return false;
    const stage = await trx
      .selectFrom('etapas')
      .select('id')
      .where('id', '=', stageId)
      .where('obra_id', '=', projectId)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return stage !== undefined;
  }

  return {
    projects: {
      async list(): Promise<Project[]> {
        const rows = await selectProjects().orderBy('obras.criado_em', 'desc').execute();
        return rows.map(toProject);
      },
      async listActive(): Promise<Project[]> {
        const rows = await selectProjects()
          .where('obras.arquivada_em', 'is', null)
          .orderBy('obras.criado_em', 'desc')
          .execute();
        return rows.map(toProject);
      },
      async countActive(): Promise<number> {
        const r = await trx
          .selectFrom('obras')
          .select((eb) => eb.fn.countAll<string>().as('total'))
          .where('empresa_id', '=', companyId)
          .where('arquivada_em', 'is', null)
          .executeTakeFirstOrThrow();
        return Number(r.total);
      },
      find: find,
      async create(d): Promise<Project> {
        const { id } = await trx
          .insertInto('obras')
          .values({
            empresa_id: companyId,
            nome: d.name,
            endereco: d.address ?? null,
            inicio: d.startDate ?? null,
            valor_previsto_centavos: d.plannedValueCents ?? null,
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
          ...(d.name !== undefined && { nome: d.name }),
          ...(d.address !== undefined && { endereco: d.address }),
          ...(d.startDate !== undefined && { inicio: d.startDate }),
          ...(d.plannedValueCents !== undefined && { valor_previsto_centavos: d.plannedValueCents }),
        };
        if (Object.keys(changes).length > 0) {
          const r = await trx
            .updateTable('obras')
            .set(changes)
            .where('id', '=', id)
            .where('empresa_id', '=', companyId)
            .executeTakeFirst();
          if (r.numUpdatedRows === 0n) return undefined;
        }
        return find(id);
      },
      async archive(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('obras')
          .set({ arquivada_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .where('arquivada_em', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
    },

    entries: {
      async list(filter): Promise<Entry[]> {
        if (!UUID.test(filter.projectId)) return [];
        const rows = await selectEntries()
          .where(filterCondition(filter))
          .orderBy('lancamentos.data', 'desc')
          .orderBy('lancamentos.criado_em', 'desc')
          .execute();
        return rows.map(toEntry);
      },
      find: findEntry,
      async create(d): Promise<Entry | undefined> {
        // Check the project before writing. The composite foreign key would also
        // block it, but the error would abort the whole transaction.
        if (!UUID.test(d.projectId)) return undefined;
        const project = await trx
          .selectFrom('obras')
          .select('id')
          .where('id', '=', d.projectId)
          .where('empresa_id', '=', companyId)
          .executeTakeFirst();
        if (!project) return undefined;
        const stageId = d.stageId ?? null;
        if (stageId !== null && !(await stageBelongsToProject(stageId, d.projectId))) return undefined;
        const { id } = await trx
          .insertInto('lancamentos')
          .values({
            empresa_id: companyId,
            obra_id: d.projectId,
            tipo: d.type,
            categoria: d.category,
            valor_centavos: d.amountCents,
            data: d.date,
            descricao: d.description ?? null,
            etapa_id: stageId,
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
          ...(d.type !== undefined && { tipo: d.type }),
          ...(d.category !== undefined && { categoria: d.category }),
          ...(d.amountCents !== undefined && { valor_centavos: d.amountCents }),
          ...(d.date !== undefined && { data: d.date }),
          ...(d.description !== undefined && { descricao: d.description }),
          ...(d.stageId !== undefined && { etapa_id: d.stageId }),
        };
        if (Object.keys(changes).length === 0) return findEntry(id);
        const r = await trx
          .updateTable('lancamentos')
          .set({ ...changes, alterado_por: sql<string>`usuario_atual()`, alterado_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .where('excluido_em', 'is', null)
          .executeTakeFirst();
        if (r.numUpdatedRows === 0n) return undefined;
        return findEntry(id);
      },
      async delete(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('lancamentos')
          .set({ excluido_por: sql<string>`usuario_atual()`, excluido_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .where('excluido_em', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
      async totalsByCategory(filter) {
        if (!UUID.test(filter.projectId)) return [];
        const rows = await trx
          .selectFrom('lancamentos')
          .select((eb) => [
            'lancamentos.tipo',
            'lancamentos.categoria',
            eb.fn.countAll<string>().as('quantidade'),
            eb.fn.sum<string>('lancamentos.valor_centavos').as('total'),
          ])
          .where('lancamentos.empresa_id', '=', companyId)
          .where('lancamentos.excluido_em', 'is', null)
          .where(filterCondition(filter))
          .groupBy(['lancamentos.tipo', 'lancamentos.categoria'])
          .orderBy('lancamentos.tipo')
          .orderBy('lancamentos.categoria')
          .execute();
        return rows.map((l) => ({
          type: l.tipo,
          category: l.categoria as Category,
          count: Number(l.quantidade),
          totalCents: Number(l.total),
        }));
      },
      async totalsByStage(filter) {
        if (!UUID.test(filter.projectId)) return [];
        const rows = await trx
          .selectFrom('lancamentos')
          .leftJoin('etapas as etapa', (j) =>
            j
              .onRef('etapa.id', '=', 'lancamentos.etapa_id')
              .onRef('etapa.empresa_id', '=', 'lancamentos.empresa_id'),
          )
          .select((eb) => [
            'lancamentos.etapa_id',
            'etapa.nome',
            'etapa.ordem',
            'etapa.arquivada_em',
            eb.fn.countAll<string>().as('quantidade'),
            eb.fn.sum<string>('lancamentos.valor_centavos').as('total'),
          ])
          .where('lancamentos.empresa_id', '=', companyId)
          .where('lancamentos.excluido_em', 'is', null)
          .where(filterCondition({ ...filter, type: 'despesa' }))
          .groupBy(['lancamentos.etapa_id', 'etapa.nome', 'etapa.ordem', 'etapa.arquivada_em'])
          .execute();
        return rows
          .map((l) => ({
            stageId: l.etapa_id,
            name: l.nome,
            position: l.ordem,
            archived: l.arquivada_em !== null,
            count: Number(l.quantidade),
            totalCents: Number(l.total),
          }))
          .sort(orderOfTotalsByStage);
      },
      async lastExpenseStage(projectId) {
        if (!UUID.test(projectId)) return null;
        const last = await trx
          .selectFrom('lancamentos')
          .leftJoin('etapas as etapa', (j) =>
            j
              .onRef('etapa.id', '=', 'lancamentos.etapa_id')
              .onRef('etapa.empresa_id', '=', 'lancamentos.empresa_id'),
          )
          .select(['lancamentos.etapa_id', 'etapa.arquivada_em'])
          .where('lancamentos.empresa_id', '=', companyId)
          .where('lancamentos.obra_id', '=', projectId)
          .where('lancamentos.tipo', '=', 'despesa')
          .where('lancamentos.excluido_em', 'is', null)
          .orderBy('lancamentos.criado_em', 'desc')
          .limit(1)
          .executeTakeFirst();
        if (!last || last.arquivada_em !== null) return null;
        return last.etapa_id;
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
      .selectFrom('etapas')
      .leftJoin('usuarios as alterador', 'alterador.id', 'etapas.alterado_por')
      .select([
        'etapas.id',
        'etapas.empresa_id',
        'etapas.obra_id',
        'etapas.nome',
        'etapas.ordem',
        'etapas.peso',
        'etapas.percentual_concluido',
        'etapas.alterado_por',
        'alterador.nome as alterado_por_nome',
        'etapas.alterado_em',
      ])
      .where('etapas.empresa_id', '=', companyId)
      .where('etapas.arquivada_em', 'is', null);
  }

  async function list(projectId: string): Promise<Stage[]> {
    if (!UUID.test(projectId)) return [];
    const rows = await selectStages()
      .where('etapas.obra_id', '=', projectId)
      .orderBy('etapas.ordem')
      .orderBy('etapas.criado_em')
      .execute();
    return rows.map(toStage);
  }

  async function find(id: string): Promise<Stage | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await selectStages().where('etapas.id', '=', id).executeTakeFirst();
    return row && toStage(row);
  }

  return {
    list: list,
    find: find,
    async saveList(projectId, items) {
      if (!UUID.test(projectId)) return undefined;
      const project = await trx
        .selectFrom('obras')
        .select('id')
        .where('id', '=', projectId)
        .where('empresa_id', '=', companyId)
        .executeTakeFirst();
      if (!project) return undefined;

      // Lock the project's stages until the end of the transaction: two people saving
      // the list at the same time run one after the other.
      const existing = await trx
        .selectFrom('etapas')
        .select(['id', 'nome', 'peso', 'ordem'])
        .where('obra_id', '=', projectId)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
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
          .updateTable('etapas')
          .set({ arquivada_por: sql<string>`usuario_atual()`, arquivada_em: sql<Date>`now()` })
          .where('empresa_id', '=', companyId)
          .where('id', 'in', removed)
          .execute();
      }

      for (const [order, e] of items.entries()) {
        const current = e.id === undefined ? undefined : byId.get(e.id);
        if (!current) {
          await trx
            .insertInto('etapas')
            .values({ empresa_id: companyId, obra_id: projectId, nome: e.name, ordem: order, peso: e.weight })
            .execute();
        } else if (current.nome !== e.name || current.peso !== e.weight || current.ordem !== order) {
          await trx
            .updateTable('etapas')
            .set({
              nome: e.name,
              peso: e.weight,
              ordem: order,
              alterado_por: sql<string>`usuario_atual()`,
              alterado_em: sql<Date>`now()`,
            })
            .where('id', '=', current.id)
            .where('empresa_id', '=', companyId)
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
        .selectFrom('etapas')
        .select('percentual_concluido')
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
        .forUpdate()
        .executeTakeFirst();
      if (!before) return undefined;
      const previousPercent = before.percentual_concluido;

      if ((expected === undefined || expected === previousPercent) && previousPercent !== percent) {
        await trx
          .updateTable('etapas')
          .set({
            percentual_concluido: percent,
            alterado_por: sql<string>`usuario_atual()`,
            alterado_em: sql<Date>`now()`,
          })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .execute();
        await trx
          .insertInto('etapas_historico')
          .values({ empresa_id: companyId, etapa_id: id, de: previousPercent, para: percent })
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
        .selectFrom('etapas_historico')
        .leftJoin('usuarios', 'usuarios.id', 'etapas_historico.criado_por')
        .select([
          'etapas_historico.id',
          'etapas_historico.etapa_id',
          'etapas_historico.de',
          'etapas_historico.para',
          'etapas_historico.criado_por',
          'usuarios.nome as criado_por_nome',
          'etapas_historico.criado_em',
        ])
        .where('etapas_historico.empresa_id', '=', companyId)
        .where('etapas_historico.etapa_id', '=', stageId)
        .orderBy('etapas_historico.criado_em', 'desc')
        .execute();
      return rows.map((l) => ({
        id: l.id,
        stageId: l.etapa_id,
        from: l.de,
        to: l.para,
        createdBy: l.criado_por,
        createdByName: l.criado_por_nome,
        createdAt: new Date(l.criado_em),
      }));
    },
  };
}

// Project, period, type and category, for the list and the totals. Every value goes
// as a parameter; nothing from the filter enters the SQL text.
function filterCondition(filter: EntryFilter) {
  const parts = [sql`lancamentos.obra_id = ${filter.projectId}`];
  if (filter.from !== undefined) parts.push(sql`lancamentos.data >= ${filter.from}`);
  if (filter.to !== undefined) parts.push(sql`lancamentos.data <= ${filter.to}`);
  if (filter.type !== undefined) parts.push(sql`lancamentos.tipo = ${filter.type}`);
  if (filter.category !== undefined) parts.push(sql`lancamentos.categoria = ${filter.category}`);
  return sql<boolean>`${sql.join(parts, sql` and `)}`;
}

// Ids come from the URL and forms: a text that is not a uuid would make Postgres
// throw a syntax error. We treat it as "does not exist".
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ProjectRow {
  id: string;
  empresa_id: string;
  nome: string;
  endereco: string | null;
  inicio: string | null;
  valor_previsto_centavos: string | null;
  criada_por: string | null;
  criada_por_nome: string | null;
  criado_em: Date;
  arquivada_em: Date | null;
}

function toProject(l: ProjectRow): Project {
  return {
    id: l.id,
    companyId: l.empresa_id,
    name: l.nome,
    address: l.endereco,
    startDate: l.inicio,
    plannedValueCents: l.valor_previsto_centavos === null ? null : Number(l.valor_previsto_centavos),
    createdBy: l.criada_por,
    createdByName: l.criada_por_nome,
    createdAt: new Date(l.criado_em),
    archivedAt: l.arquivada_em === null ? null : new Date(l.arquivada_em),
  };
}

interface EntryRow {
  id: string;
  empresa_id: string;
  obra_id: string;
  tipo: 'despesa' | 'receita';
  categoria: string;
  valor_centavos: string;
  data: string;
  descricao: string | null;
  etapa_id: string | null;
  etapa_nome: string | null;
  criado_por: string | null;
  criado_por_nome: string | null;
  criado_em: Date;
  alterado_por: string | null;
  alterado_por_nome: string | null;
  alterado_em: Date | null;
}

function toEntry(l: EntryRow): Entry {
  return {
    id: l.id,
    companyId: l.empresa_id,
    projectId: l.obra_id,
    type: l.tipo,
    // The database only accepts the categories of the type (check in migration 0003).
    category: l.categoria as Category,
    amountCents: Number(l.valor_centavos),
    date: l.data,
    description: l.descricao,
    stageId: l.etapa_id,
    stageName: l.etapa_id === null ? null : l.etapa_nome,
    createdBy: l.criado_por,
    createdByName: l.criado_por_nome,
    createdAt: new Date(l.criado_em),
    updatedBy: l.alterado_por,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.alterado_em === null ? null : new Date(l.alterado_em),
  };
}

interface StageRow {
  id: string;
  empresa_id: string;
  obra_id: string;
  nome: string;
  ordem: number;
  peso: number;
  percentual_concluido: number;
  alterado_por: string | null;
  alterado_por_nome: string | null;
  alterado_em: Date | null;
}

function toStage(l: StageRow): Stage {
  return {
    id: l.id,
    companyId: l.empresa_id,
    projectId: l.obra_id,
    name: l.nome,
    position: l.ordem,
    weight: l.peso,
    percentComplete: l.percentual_concluido,
    updatedBy: l.alterado_por,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.alterado_em === null ? null : new Date(l.alterado_em),
  };
}

// Used in tests to check that the context does not leak between transactions.
export async function currentCompanyOutsideTransaction(db: Kysely<ObramedDatabase>): Promise<string | null> {
  const r = await sql<{ empresa: string | null }>`select empresa_atual() as empresa`.execute(db);
  return r.rows[0]?.empresa ?? null;
}

function toUser(row: {
  id: string;
  email: string;
  nome: string;
  senha_hash: string;
  email_verified_at: Date | null;
}): User {
  return {
    id: row.id,
    email: row.email,
    name: row.nome,
    passwordHash: row.senha_hash,
    emailVerifiedAt: row.email_verified_at ? new Date(row.email_verified_at) : null,
  };
}
