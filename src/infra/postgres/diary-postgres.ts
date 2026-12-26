import { sql } from 'kysely';
import type { DiaryEntry, DiaryEntryResult } from '@/domain/entities';
import type { DiaryRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Postgres adapter for the project diary (#14). Same pattern as the other
// repositories: RLS is the first layer and the empresa_id filter here is the
// second.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** Postgres code for a unique constraint violation. */
const UNIQUE_VIOLATION = '23505';

export function diaryRepository(trx: Trx, companyId: string): DiaryRepository {
  function select() {
    return trx
      .selectFrom('diario_registros')
      .leftJoin('usuarios as criador', 'criador.id', 'diario_registros.criado_por')
      .leftJoin('usuarios as alterador', 'alterador.id', 'diario_registros.alterado_por')
      .select([
        'diario_registros.id',
        'diario_registros.empresa_id',
        'diario_registros.obra_id',
        sql<string>`to_char(diario_registros.data, 'YYYY-MM-DD')`.as('data'),
        'diario_registros.clima',
        'diario_registros.equipe',
        'diario_registros.servicos',
        'diario_registros.criado_por',
        'criador.nome as criado_por_nome',
        'diario_registros.criado_em',
        'diario_registros.alterado_por',
        'alterador.nome as alterado_por_nome',
        'diario_registros.alterado_em',
      ])
      .where('diario_registros.empresa_id', '=', companyId);
  }

  async function findById(id: string): Promise<DiaryEntry | undefined> {
    const row = await select().where('diario_registros.id', '=', id).executeTakeFirst();
    return row && toDiaryEntry(row);
  }

  async function projectOfCompany(projectId: string): Promise<boolean> {
    if (!UUID.test(projectId)) return false;
    const project = await trx
      .selectFrom('obras')
      .select('id')
      .where('id', '=', projectId)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return project !== undefined;
  }

  return {
    async list(projectId, page = {}): Promise<DiaryEntry[]> {
      if (!UUID.test(projectId)) return [];
      if (page.before !== undefined && !DATE_PATTERN.test(page.before)) return [];
      const limit = Math.min(Math.max(Math.trunc(page.limit ?? DEFAULT_LIMIT), 1), MAX_LIMIT);
      let query = select().where('diario_registros.obra_id', '=', projectId);
      if (page.before !== undefined)
        query = query.where(sql<boolean>`diario_registros.data < ${page.before}::date`);
      const rows = await query.orderBy('diario_registros.data', 'desc').limit(limit).execute();
      return rows.map(toDiaryEntry);
    },

    async findByDate(projectId, date): Promise<DiaryEntry | undefined> {
      if (!UUID.test(projectId) || !DATE_PATTERN.test(date)) return undefined;
      const row = await select()
        .where('diario_registros.obra_id', '=', projectId)
        .where(sql<boolean>`diario_registros.data = ${date}::date`)
        .executeTakeFirst();
      return row && toDiaryEntry(row);
    },

    async create(d): Promise<DiaryEntryResult | undefined> {
      // Check the project before writing. The composite foreign key would also
      // block it, but the error would abort the whole transaction.
      if (!(await projectOfCompany(d.projectId))) return undefined;
      // "on conflict do nothing": if two people save the same day at the same time,
      // the second gets "day already recorded" without an error.
      const created = await trx
        .insertInto('diario_registros')
        .values({
          empresa_id: companyId,
          obra_id: d.projectId,
          data: d.date,
          clima: d.weather,
          equipe: d.crewSize,
          servicos: d.services,
        })
        .onConflict((onConflict) => onConflict.constraint('diario_um_por_dia').doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!created) return { status: 'dia_ja_registrado' };
      const diaryEntry = await findById(created.id);
      if (!diaryEntry) throw new Error('registro criado não encontrado');
      return { status: 'salvo', entry: diaryEntry };
    },

    async update(id, d): Promise<DiaryEntryResult | undefined> {
      if (!UUID.test(id)) return undefined;
      const current = await findById(id);
      if (!current) return undefined;
      const changes = {
        ...(d.date !== undefined && { data: d.date }),
        ...(d.weather !== undefined && { clima: d.weather }),
        ...(d.crewSize !== undefined && { equipe: d.crewSize }),
        ...(d.services !== undefined && { servicos: d.services }),
      };
      if (Object.keys(changes).length === 0) return { status: 'salvo', entry: current };

      // Changing the date can hit the unique constraint. The savepoint lets us undo
      // only this UPDATE, without losing the rest of the transaction.
      await sql`savepoint diario_alterar`.execute(trx);
      try {
        await trx
          .updateTable('diario_registros')
          .set({ ...changes, alterado_por: sql<string>`usuario_atual()`, alterado_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .execute();
      } catch (error) {
        if ((error as { code?: string }).code !== UNIQUE_VIOLATION) throw error;
        await sql`rollback to savepoint diario_alterar`.execute(trx);
        return { status: 'dia_ja_registrado' };
      }
      await sql`release savepoint diario_alterar`.execute(trx);
      const diaryEntry = await findById(id);
      if (!diaryEntry) throw new Error('registro alterado não encontrado');
      return { status: 'salvo', entry: diaryEntry };
    },
  };
}

interface DiaryRow {
  id: string;
  empresa_id: string;
  obra_id: string;
  data: string;
  clima: DiaryEntry['weather'];
  equipe: number;
  servicos: string;
  criado_por: string | null;
  criado_por_nome: string | null;
  criado_em: Date;
  alterado_por: string | null;
  alterado_por_nome: string | null;
  alterado_em: Date | null;
}

function toDiaryEntry(l: DiaryRow): DiaryEntry {
  return {
    id: l.id,
    companyId: l.empresa_id,
    projectId: l.obra_id,
    date: l.data,
    weather: l.clima,
    crewSize: l.equipe,
    services: l.servicos,
    createdBy: l.criado_por,
    createdByName: l.criado_por_nome,
    createdAt: new Date(l.criado_em),
    updatedBy: l.alterado_por,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.alterado_em === null ? null : new Date(l.alterado_em),
  };
}
