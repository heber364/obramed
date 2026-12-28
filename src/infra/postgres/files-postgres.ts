import { sql } from 'kysely';
import type { Photo } from '@/domain/entities';
import type { PhotosRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Postgres adapter for project photos (#13). Same pattern as the other
// repositories: RLS is the first layer and the company_id filter here is the
// second. A deleted photo disappears from every read.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function filesRepository(trx: Trx, companyId: string): PhotosRepository {
  function select() {
    return trx
      .selectFrom('files')
      .leftJoin('users as criador', 'criador.id', 'files.created_by')
      .select([
        'files.id',
        'files.company_id',
        'files.project_id',
        'files.blob_key',
        'files.thumbnail_key',
        'files.content_type',
        'files.thumbnail_content_type',
        'files.size_bytes',
        'files.thumbnail_size_bytes',
        'files.width',
        'files.height',
        'files.created_by',
        'criador.name as criado_por_nome',
        'files.created_at',
        sql<string>`to_char(files.diary_date, 'YYYY-MM-DD')`.as('diary_date'),
      ])
      .where('files.company_id', '=', companyId)
      .where('files.deleted_at', 'is', null);
  }

  async function find(id: string): Promise<Photo | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await select().where('files.id', '=', id).executeTakeFirst();
    return row && toFile(row);
  }

  return {
    async list(projectId): Promise<Photo[]> {
      if (!UUID.test(projectId)) return [];
      const rows = await select()
        .where('files.project_id', '=', projectId)
        .orderBy('files.diary_date', 'desc')
        .orderBy('files.created_at', 'desc')
        .orderBy('files.id', 'desc')
        .execute();
      return rows.map(toFile);
    },

    async listForDay(projectId, date): Promise<Photo[]> {
      if (!UUID.test(projectId) || !DATE_PATTERN.test(date)) return [];
      const rows = await select()
        .where('files.project_id', '=', projectId)
        .where(sql<boolean>`files.diary_date = ${date}::date`)
        .orderBy('files.created_at', 'desc')
        .orderBy('files.id', 'desc')
        .execute();
      return rows.map(toFile);
    },

    find: find,

    async create(d): Promise<Photo | undefined> {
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
      const created = await trx
        .insertInto('files')
        .values({
          company_id: companyId,
          project_id: d.projectId,
          blob_key: d.key,
          thumbnail_key: d.thumbnailKey,
          content_type: d.type,
          thumbnail_content_type: d.thumbnailType,
          size_bytes: d.size,
          thumbnail_size_bytes: d.thumbnailSize,
          width: d.width,
          height: d.height,
          diary_date: d.diaryDate,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const file = await find(created.id);
      if (!file) throw new Error('arquivo criado não encontrado');
      return file;
    },

    async delete(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('files')
        .set({ deleted_by: sql<string>`current_user_id()`, deleted_at: sql<Date>`now()` })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();
      return Number(r.numUpdatedRows) > 0;
    },

    async moveToDay(id, date): Promise<boolean> {
      if (!UUID.test(id) || !DATE_PATTERN.test(date)) return false;
      const r = await trx
        .updateTable('files')
        .set({ diary_date: date })
        .where('id', '=', id)
        .where('company_id', '=', companyId)
        .where('deleted_at', 'is', null)
        .executeTakeFirst();
      return Number(r.numUpdatedRows) > 0;
    },

    async usedSpace(): Promise<number> {
      const row = await trx
        .selectFrom('files')
        .select(sql<string>`coalesce(sum(size_bytes + thumbnail_size_bytes), 0)`.as('total'))
        .where('company_id', '=', companyId)
        .where('deleted_at', 'is', null)
        .executeTakeFirstOrThrow();
      return Number(row.total);
    },
  };
}

interface FileRow {
  id: string;
  company_id: string;
  project_id: string;
  blob_key: string;
  thumbnail_key: string;
  content_type: Photo['type'];
  thumbnail_content_type: Photo['thumbnailType'];
  size_bytes: number;
  thumbnail_size_bytes: number;
  width: number;
  height: number;
  created_by: string | null;
  criado_por_nome: string | null;
  created_at: Date;
  diary_date: string;
}

function toFile(l: FileRow): Photo {
  return {
    id: l.id,
    companyId: l.company_id,
    projectId: l.project_id,
    key: l.blob_key,
    thumbnailKey: l.thumbnail_key,
    type: l.content_type,
    thumbnailType: l.thumbnail_content_type,
    size: l.size_bytes,
    thumbnailSize: l.thumbnail_size_bytes,
    width: l.width,
    height: l.height,
    createdBy: l.created_by,
    createdByName: l.criado_por_nome,
    createdAt: new Date(l.created_at),
    diaryDate: l.diary_date,
  };
}
