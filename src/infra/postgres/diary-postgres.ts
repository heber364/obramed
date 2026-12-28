import { sql } from 'kysely';
import type { DiaryEntry, DiaryEntryResult } from '@/domain/entities';
import type { DiaryRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Postgres adapter for the project diary (#14). Same pattern as the other
// repositories: RLS is the first layer and the company_id filter here is the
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
      .selectFrom('diary_entries')
      .leftJoin('users as criador', 'criador.id', 'diary_entries.created_by')
      .leftJoin('users as alterador', 'alterador.id', 'diary_entries.updated_by')
      .select([
        'diary_entries.id',
        'diary_entries.company_id',
        'diary_entries.project_id',
        sql<string>`to_char(diary_entries.entry_date, 'YYYY-MM-DD')`.as('data'),
        'diary_entries.weather',
        'diary_entries.crew_count',
        'diary_entries.work_done',
        'diary_entries.created_by',
        'criador.name as criado_por_nome',
        'diary_entries.created_at',
        'diary_entries.updated_by',
        'alterador.name as alterado_por_nome',
        'diary_entries.updated_at',
      ])
      .where('diary_entries.company_id', '=', companyId);
  }

  async function findById(id: string): Promise<DiaryEntry | undefined> {
    const row = await select().where('diary_entries.id', '=', id).executeTakeFirst();
    return row && toDiaryEntry(row);
  }

  async function projectOfCompany(projectId: string): Promise<boolean> {
    if (!UUID.test(projectId)) return false;
    const project = await trx
      .selectFrom('projects')
      .select('id')
      .where('id', '=', projectId)
      .where('company_id', '=', companyId)
      .executeTakeFirst();
    return project !== undefined;
  }

  return {
    async list(projectId, page = {}): Promise<DiaryEntry[]> {
      if (!UUID.test(projectId)) return [];
      if (page.before !== undefined && !DATE_PATTERN.test(page.before)) return [];
      const limit = Math.min(Math.max(Math.trunc(page.limit ?? DEFAULT_LIMIT), 1), MAX_LIMIT);
      let query = select().where('diary_entries.project_id', '=', projectId);
      if (page.before !== undefined)
        query = query.where(sql<boolean>`diary_entries.entry_date < ${page.before}::date`);
      const rows = await query.orderBy('diary_entries.entry_date', 'desc').limit(limit).execute();
      return rows.map(toDiaryEntry);
    },

    async findByDate(projectId, date): Promise<DiaryEntry | undefined> {
      if (!UUID.test(projectId) || !DATE_PATTERN.test(date)) return undefined;
      const row = await select()
        .where('diary_entries.project_id', '=', projectId)
        .where(sql<boolean>`diary_entries.entry_date = ${date}::date`)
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
        .insertInto('diary_entries')
        .values({
          company_id: companyId,
          project_id: d.projectId,
          entry_date: d.date,
          weather: d.weather,
          crew_count: d.crewSize,
          work_done: d.services,
        })
        .onConflict((onConflict) => onConflict.constraint('diary_one_per_day').doNothing())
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
        ...(d.date !== undefined && { entry_date: d.date }),
        ...(d.weather !== undefined && { weather: d.weather }),
        ...(d.crewSize !== undefined && { crew_count: d.crewSize }),
        ...(d.services !== undefined && { work_done: d.services }),
      };
      if (Object.keys(changes).length === 0) return { status: 'salvo', entry: current };

      // Changing the date can hit the unique constraint. The savepoint lets us undo
      // only this UPDATE, without losing the rest of the transaction.
      await sql`savepoint diary_update`.execute(trx);
      try {
        await trx
          .updateTable('diary_entries')
          .set({ ...changes, updated_by: sql<string>`current_user_id()`, updated_at: sql<Date>`now()` })
          .where('id', '=', id)
          .where('company_id', '=', companyId)
          .execute();
      } catch (error) {
        if ((error as { code?: string }).code !== UNIQUE_VIOLATION) throw error;
        await sql`rollback to savepoint diary_update`.execute(trx);
        return { status: 'dia_ja_registrado' };
      }
      await sql`release savepoint diary_update`.execute(trx);
      const diaryEntry = await findById(id);
      if (!diaryEntry) throw new Error('registro alterado não encontrado');
      return { status: 'salvo', entry: diaryEntry };
    },
  };
}

interface DiaryRow {
  id: string;
  company_id: string;
  project_id: string;
  data: string;
  weather: DiaryEntry['weather'];
  crew_count: number;
  work_done: string;
  created_by: string | null;
  criado_por_nome: string | null;
  created_at: Date;
  updated_by: string | null;
  alterado_por_nome: string | null;
  updated_at: Date | null;
}

function toDiaryEntry(l: DiaryRow): DiaryEntry {
  return {
    id: l.id,
    companyId: l.company_id,
    projectId: l.project_id,
    date: l.data,
    weather: l.weather,
    crewSize: l.crew_count,
    services: l.work_done,
    createdBy: l.created_by,
    createdByName: l.criado_por_nome,
    createdAt: new Date(l.created_at),
    updatedBy: l.updated_by,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.updated_at === null ? null : new Date(l.updated_at),
  };
}
