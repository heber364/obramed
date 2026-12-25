import { sql } from 'kysely';
import type { Photo } from '@/domain/entities';
import type { PhotosRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Postgres adapter for project photos (#13). Same pattern as the other
// repositories: RLS is the first layer and the empresa_id filter here is the
// second. A deleted photo disappears from every read.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function filesRepository(trx: Trx, companyId: string): PhotosRepository {
  function select() {
    return trx
      .selectFrom('arquivos')
      .leftJoin('usuarios as criador', 'criador.id', 'arquivos.criado_por')
      .select([
        'arquivos.id',
        'arquivos.empresa_id',
        'arquivos.obra_id',
        'arquivos.chave',
        'arquivos.chave_miniatura',
        'arquivos.tipo',
        'arquivos.tipo_miniatura',
        'arquivos.tamanho',
        'arquivos.tamanho_miniatura',
        'arquivos.largura',
        'arquivos.altura',
        'arquivos.criado_por',
        'criador.nome as criado_por_nome',
        'arquivos.criado_em',
        sql<string>`to_char(arquivos.data_do_diario, 'YYYY-MM-DD')`.as('data_do_diario'),
      ])
      .where('arquivos.empresa_id', '=', companyId)
      .where('arquivos.excluido_em', 'is', null);
  }

  async function find(id: string): Promise<Photo | undefined> {
    if (!UUID.test(id)) return undefined;
    const row = await select().where('arquivos.id', '=', id).executeTakeFirst();
    return row && toFile(row);
  }

  return {
    async list(projectId): Promise<Photo[]> {
      if (!UUID.test(projectId)) return [];
      const rows = await select()
        .where('arquivos.obra_id', '=', projectId)
        .orderBy('arquivos.data_do_diario', 'desc')
        .orderBy('arquivos.criado_em', 'desc')
        .orderBy('arquivos.id', 'desc')
        .execute();
      return rows.map(toFile);
    },

    async listForDay(projectId, date): Promise<Photo[]> {
      if (!UUID.test(projectId) || !DATE_PATTERN.test(date)) return [];
      const rows = await select()
        .where('arquivos.obra_id', '=', projectId)
        .where(sql<boolean>`arquivos.data_do_diario = ${date}::date`)
        .orderBy('arquivos.criado_em', 'desc')
        .orderBy('arquivos.id', 'desc')
        .execute();
      return rows.map(toFile);
    },

    find: find,

    async create(d): Promise<Photo | undefined> {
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
      const created = await trx
        .insertInto('arquivos')
        .values({
          empresa_id: companyId,
          obra_id: d.projectId,
          chave: d.key,
          chave_miniatura: d.thumbnailKey,
          tipo: d.type,
          tipo_miniatura: d.thumbnailType,
          tamanho: d.size,
          tamanho_miniatura: d.thumbnailSize,
          largura: d.width,
          altura: d.height,
          data_do_diario: d.diaryDate,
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
        .updateTable('arquivos')
        .set({ excluido_por: sql<string>`usuario_atual()`, excluido_em: sql<Date>`now()` })
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('excluido_em', 'is', null)
        .executeTakeFirst();
      return Number(r.numUpdatedRows) > 0;
    },

    async moveToDay(id, date): Promise<boolean> {
      if (!UUID.test(id) || !DATE_PATTERN.test(date)) return false;
      const r = await trx
        .updateTable('arquivos')
        .set({ data_do_diario: date })
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('excluido_em', 'is', null)
        .executeTakeFirst();
      return Number(r.numUpdatedRows) > 0;
    },

    async usedSpace(): Promise<number> {
      const row = await trx
        .selectFrom('arquivos')
        .select(sql<string>`coalesce(sum(tamanho + tamanho_miniatura), 0)`.as('total'))
        .where('empresa_id', '=', companyId)
        .where('excluido_em', 'is', null)
        .executeTakeFirstOrThrow();
      return Number(row.total);
    },
  };
}

interface FileRow {
  id: string;
  empresa_id: string;
  obra_id: string;
  chave: string;
  chave_miniatura: string;
  tipo: Photo['type'];
  tipo_miniatura: Photo['thumbnailType'];
  tamanho: number;
  tamanho_miniatura: number;
  largura: number;
  altura: number;
  criado_por: string | null;
  criado_por_nome: string | null;
  criado_em: Date;
  data_do_diario: string;
}

function toFile(l: FileRow): Photo {
  return {
    id: l.id,
    companyId: l.empresa_id,
    projectId: l.obra_id,
    key: l.chave,
    thumbnailKey: l.chave_miniatura,
    type: l.tipo,
    thumbnailType: l.tipo_miniatura,
    size: l.tamanho,
    thumbnailSize: l.tamanho_miniatura,
    width: l.largura,
    height: l.altura,
    createdBy: l.criado_por,
    createdByName: l.criado_por_nome,
    createdAt: new Date(l.criado_em),
    diaryDate: l.data_do_diario,
  };
}
