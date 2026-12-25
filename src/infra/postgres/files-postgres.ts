import { sql } from 'kysely';
import type { Photo } from '@/domain/entities';
import type { PhotosRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Adaptador Postgres das fotos da obra (#13). Mesmo padrão dos outros
// repositórios: o RLS é a primeira camada e o filtro por empresa_id aqui é a
// segunda. Foto excluída some de todas as leituras.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export function repositorioDeArquivos(trx: Trx, companyId: string): PhotosRepository {
  function selecionar() {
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

  async function buscar(id: string): Promise<Photo | undefined> {
    if (!UUID.test(id)) return undefined;
    const linha = await selecionar().where('arquivos.id', '=', id).executeTakeFirst();
    return linha && paraArquivo(linha);
  }

  return {
    async list(obraId): Promise<Photo[]> {
      if (!UUID.test(obraId)) return [];
      const linhas = await selecionar()
        .where('arquivos.obra_id', '=', obraId)
        .orderBy('arquivos.data_do_diario', 'desc')
        .orderBy('arquivos.criado_em', 'desc')
        .orderBy('arquivos.id', 'desc')
        .execute();
      return linhas.map(paraArquivo);
    },

    async listForDay(obraId, data): Promise<Photo[]> {
      if (!UUID.test(obraId) || !DATA.test(data)) return [];
      const linhas = await selecionar()
        .where('arquivos.obra_id', '=', obraId)
        .where(sql<boolean>`arquivos.data_do_diario = ${data}::date`)
        .orderBy('arquivos.criado_em', 'desc')
        .orderBy('arquivos.id', 'desc')
        .execute();
      return linhas.map(paraArquivo);
    },

    find: buscar,

    async create(d): Promise<Photo | undefined> {
      // Confere a obra antes de gravar. A chave estrangeira composta também
      // barraria, mas o erro derrubaria a transação inteira.
      if (!UUID.test(d.projectId)) return undefined;
      const obra = await trx
        .selectFrom('obras')
        .select('id')
        .where('id', '=', d.projectId)
        .where('empresa_id', '=', companyId)
        .executeTakeFirst();
      if (!obra) return undefined;
      const criado = await trx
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
      const arquivo = await buscar(criado.id);
      if (!arquivo) throw new Error('arquivo criado não encontrado');
      return arquivo;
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

    async moveToDay(id, data): Promise<boolean> {
      if (!UUID.test(id) || !DATA.test(data)) return false;
      const r = await trx
        .updateTable('arquivos')
        .set({ data_do_diario: data })
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('excluido_em', 'is', null)
        .executeTakeFirst();
      return Number(r.numUpdatedRows) > 0;
    },

    async usedSpace(): Promise<number> {
      const linha = await trx
        .selectFrom('arquivos')
        .select(sql<string>`coalesce(sum(tamanho + tamanho_miniatura), 0)`.as('total'))
        .where('empresa_id', '=', companyId)
        .where('excluido_em', 'is', null)
        .executeTakeFirstOrThrow();
      return Number(linha.total);
    },
  };
}

interface LinhaArquivo {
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

function paraArquivo(l: LinhaArquivo): Photo {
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
