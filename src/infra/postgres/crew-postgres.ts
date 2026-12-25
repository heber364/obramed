import { sql } from 'kysely';
import type { CrewMember, DayAttendance } from '@/domain/entities';
import type { CrewRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Postgres adapter for the account crew and who came on each day (#73).
// Same pattern as the other repositories: RLS is the first layer and the
// empresa_id filter here is the second.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const COLUMNS = ['id', 'nome', 'funcao', 'criado_em', 'arquivada_em'] as const;

function toMember(l: {
  id: string;
  nome: string;
  funcao: string;
  criado_em: Date;
  arquivada_em: Date | null;
}): CrewMember {
  return { id: l.id, name: l.nome, jobTitle: l.funcao, createdAt: l.criado_em, archivedAt: l.arquivada_em };
}

export function crewRepository(trx: Trx, companyId: string): CrewRepository {
  async function companyDiaryEntry(diaryEntryId: string): Promise<boolean> {
    if (!UUID.test(diaryEntryId)) return false;
    const r = await trx
      .selectFrom('diario_registros')
      .select('id')
      .where('id', '=', diaryEntryId)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return r !== undefined;
  }

  async function find(id: string): Promise<CrewMember | undefined> {
    if (!UUID.test(id)) return undefined;
    const l = await trx
      .selectFrom('equipe_pessoas')
      .select(COLUMNS)
      .where('id', '=', id)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return l && toMember(l);
  }

  async function attendanceOfDiaryEntry(diaryEntryId: string): Promise<DayAttendance[]> {
    if (!UUID.test(diaryEntryId)) return [];
    const rows = await trx
      .selectFrom('diario_presencas as pr')
      .innerJoin('equipe_pessoas as pe', (j) =>
        j.onRef('pe.id', '=', 'pr.pessoa_id').onRef('pe.empresa_id', '=', 'pr.empresa_id'),
      )
      .select(['pr.pessoa_id', 'pr.funcao'])
      .where('pr.empresa_id', '=', companyId)
      .where('pr.registro_id', '=', diaryEntryId)
      .orderBy(sql`lower(pe.nome)`)
      .orderBy('pe.id')
      .execute();
    return rows.map((l) => ({ memberId: l.pessoa_id, jobTitle: l.funcao }));
  }

  return {
    async list(options = {}): Promise<CrewMember[]> {
      let q = trx.selectFrom('equipe_pessoas').select(COLUMNS).where('empresa_id', '=', companyId);
      if (!options.withArchived) q = q.where('arquivada_em', 'is', null);
      const rows = await q
        .orderBy(sql`lower(nome)`)
        .orderBy('id')
        .execute();
      return rows.map(toMember);
    },

    find: find,

    async create(input): Promise<CrewMember> {
      const l = await trx
        .insertInto('equipe_pessoas')
        .values({ nome: input.name, funcao: input.jobTitle })
        .returning(COLUMNS)
        .executeTakeFirstOrThrow();
      return toMember(l);
    },

    async update(id, input): Promise<CrewMember | undefined> {
      if (!UUID.test(id)) return undefined;
      const changes = {
        ...(input.name !== undefined && { nome: input.name }),
        ...(input.jobTitle !== undefined && { funcao: input.jobTitle }),
      };
      if (Object.keys(changes).length === 0) {
        const current = await find(id);
        return current?.archivedAt === null ? current : undefined;
      }
      const l = await trx
        .updateTable('equipe_pessoas')
        .set(changes)
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
        .returning(COLUMNS)
        .executeTakeFirst();
      return l && toMember(l);
    },

    async archive(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('equipe_pessoas')
        .set({ arquivada_em: new Date() })
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
        .executeTakeFirst();
      return r.numUpdatedRows > 0n;
    },

    async restore(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('equipe_pessoas')
        .set({ arquivada_em: null })
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is not', null)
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
          .selectFrom('equipe_pessoas')
          .select('id')
          .where('empresa_id', '=', companyId)
          .where('id', 'in', ids)
          .execute();
        if (foundIds.length !== ids.length) return false;
      }
      let toDelete = trx
        .deleteFrom('diario_presencas')
        .where('empresa_id', '=', companyId)
        .where('registro_id', '=', diaryEntryId);
      if (ids.length > 0) toDelete = toDelete.where('pessoa_id', 'not in', ids);
      await toDelete.execute();
      if (ids.length > 0)
        await trx
          .insertInto('diario_presencas')
          .columns(['registro_id', 'pessoa_id', 'funcao'])
          .expression((eb) =>
            eb
              .selectFrom('equipe_pessoas')
              .select([sql<string>`${diaryEntryId}::uuid`.as('registro_id'), 'id', 'funcao'])
              .where('empresa_id', '=', companyId)
              .where('id', 'in', ids),
          )
          .onConflict((onConflict) =>
            onConflict.columns(['empresa_id', 'registro_id', 'pessoa_id']).doNothing(),
          )
          .execute();
      return true;
    },

    async previousAttendance(projectId, date): Promise<string[]> {
      if (!UUID.test(projectId) || !DATE_PATTERN.test(date)) return [];
      const last = await trx
        .selectFrom('diario_registros as d')
        .select('d.id')
        .where('d.empresa_id', '=', companyId)
        .where('d.obra_id', '=', projectId)
        .where(sql<boolean>`d.data < ${date}::date`)
        .where(({ exists, selectFrom }) =>
          exists(
            selectFrom('diario_presencas as pr')
              .select('pr.pessoa_id')
              .whereRef('pr.registro_id', '=', 'd.id')
              .where('pr.empresa_id', '=', companyId),
          ),
        )
        .orderBy('d.data', 'desc')
        .limit(1)
        .executeTakeFirst();
      if (!last) return [];
      return (await attendanceOfDiaryEntry(last.id)).map((p) => p.memberId);
    },
  };
}
