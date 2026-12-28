import { sql } from 'kysely';
import type { CrewMember, DayAttendance } from '@/domain/entities';
import type { CrewRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Postgres adapter for the account crew and who came on each day (#73).
// Same pattern as the other repositories: RLS is the first layer and the
// company_id filter here is the second.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const COLUMNS = ['id', 'name', 'job_role', 'created_at', 'archived_at'] as const;

function toMember(l: {
  id: string;
  name: string;
  job_role: string;
  created_at: Date;
  archived_at: Date | null;
}): CrewMember {
  return { id: l.id, name: l.name, jobTitle: l.job_role, createdAt: l.created_at, archivedAt: l.archived_at };
}

export function crewRepository(trx: Trx, companyId: string): CrewRepository {
  async function companyDiaryEntry(diaryEntryId: string): Promise<boolean> {
    if (!UUID.test(diaryEntryId)) return false;
    const r = await trx
      .selectFrom('diary_entries')
      .select('id')
      .where('id', '=', diaryEntryId)
      .where('company_id', '=', companyId)
      .executeTakeFirst();
    return r !== undefined;
  }

  async function find(id: string): Promise<CrewMember | undefined> {
    if (!UUID.test(id)) return undefined;
    const l = await trx
      .selectFrom('crew_members')
      .select(COLUMNS)
      .where('id', '=', id)
      .where('company_id', '=', companyId)
      .executeTakeFirst();
    return l && toMember(l);
  }

  async function attendanceOfDiaryEntry(diaryEntryId: string): Promise<DayAttendance[]> {
    if (!UUID.test(diaryEntryId)) return [];
    const rows = await trx
      .selectFrom('diary_attendance as pr')
      .innerJoin('crew_members as pe', (j) =>
        j.onRef('pe.id', '=', 'pr.crew_member_id').onRef('pe.company_id', '=', 'pr.company_id'),
      )
      .select(['pr.crew_member_id', 'pr.job_role'])
      .where('pr.company_id', '=', companyId)
      .where('pr.diary_entry_id', '=', diaryEntryId)
      .orderBy(sql`lower(pe.name)`)
      .orderBy('pe.id')
      .execute();
    return rows.map((l) => ({ memberId: l.crew_member_id, jobTitle: l.job_role }));
  }

  return {
    async list(options = {}): Promise<CrewMember[]> {
      let q = trx.selectFrom('crew_members').select(COLUMNS).where('company_id', '=', companyId);
      if (!options.withArchived) q = q.where('archived_at', 'is', null);
      const rows = await q
        .orderBy(sql`lower(name)`)
        .orderBy('id')
        .execute();
      return rows.map(toMember);
    },

    find: find,

    async create(input): Promise<CrewMember> {
      const l = await trx
        .insertInto('crew_members')
        .values({ name: input.name, job_role: input.jobTitle })
        .returning(COLUMNS)
        .executeTakeFirstOrThrow();
      return toMember(l);
    },

    async update(id, input): Promise<CrewMember | undefined> {
      if (!UUID.test(id)) return undefined;
      const changes = {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.jobTitle !== undefined && { job_role: input.jobTitle }),
      };
      if (Object.keys(changes).length === 0) {
        const current = await find(id);
        return current?.archivedAt === null ? current : undefined;
      }
      const l = await trx
        .updateTable('crew_members')
        .set(changes)
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .where('archived_at', 'is', null)
        .returning(COLUMNS)
        .executeTakeFirst();
      return l && toMember(l);
    },

    async archive(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('crew_members')
        .set({ archived_at: new Date() })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .where('archived_at', 'is', null)
        .executeTakeFirst();
      return r.numUpdatedRows > 0n;
    },

    async restore(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('crew_members')
        .set({ archived_at: null })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .where('archived_at', 'is not', null)
        .executeTakeFirst();
      return r.numUpdatedRows > 0n;
    },

    attendanceForEntry: attendanceOfDiaryEntry,

    async saveAttendance(diaryEntryId, memberIds): Promise<boolean> {
      if (!(await companyDiaryEntry(diaryEntryId))) return false;
      const ids = [...new Set(memberIds)];
      if (!ids.every((id) => UUID.test(id))) return false;
      if (ids.length > 0) {
        const foundIds = await trx
          .selectFrom('crew_members')
          .select('id')
          .where('company_id', '=', companyId)
          .where('id', 'in', ids)
          .execute();
        if (foundIds.length !== ids.length) return false;
      }
      let toDelete = trx
        .deleteFrom('diary_attendance')
        .where('company_id', '=', companyId)
        .where('diary_entry_id', '=', diaryEntryId);
      if (ids.length > 0) toDelete = toDelete.where('crew_member_id', 'not in', ids);
      await toDelete.execute();
      if (ids.length > 0)
        await trx
          .insertInto('diary_attendance')
          .columns(['diary_entry_id', 'crew_member_id', 'job_role'])
          .expression((eb) =>
            eb
              .selectFrom('crew_members')
              .select([sql<string>`${diaryEntryId}::uuid`.as('diary_entry_id'), 'id', 'job_role'])
              .where('company_id', '=', companyId)
              .where('id', 'in', ids),
          )
          .onConflict((onConflict) =>
            onConflict.columns(['company_id', 'diary_entry_id', 'crew_member_id']).doNothing(),
          )
          .execute();
      return true;
    },

    async previousAttendance(projectId, date): Promise<string[]> {
      if (!UUID.test(projectId) || !DATE_PATTERN.test(date)) return [];
      const last = await trx
        .selectFrom('diary_entries as d')
        .select('d.id')
        .where('d.company_id', '=', companyId)
        .where('d.project_id', '=', projectId)
        .where(sql<boolean>`d.entry_date < ${date}::date`)
        .where(({ exists, selectFrom }) =>
          exists(
            selectFrom('diary_attendance as pr')
              .select('pr.crew_member_id')
              .whereRef('pr.diary_entry_id', '=', 'd.id')
              .where('pr.company_id', '=', companyId),
          ),
        )
        .orderBy('d.entry_date', 'desc')
        .limit(1)
        .executeTakeFirst();
      if (!last) return [];
      return (await attendanceOfDiaryEntry(last.id)).map((p) => p.memberId);
    },
  };
}
