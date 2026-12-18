import { sql } from 'kysely';
import type { Arquivo } from '@/dominio/entidades';
import type { ArquivosRepositorio } from '@/dominio/repositorios';
import type { Trx } from './contexto';

// Adaptador Postgres das fotos da obra (#13). Mesmo padrão dos outros
// repositórios: o RLS é a primeira camada e o filtro por empresa_id aqui é a
// segunda. Foto excluída some de todas as leituras.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export function repositorioDeArquivos(trx: Trx, empresaId: string): ArquivosRepositorio {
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
      .where('arquivos.empresa_id', '=', empresaId)
      .where('arquivos.excluido_em', 'is', null);
  }

  async function buscar(id: string): Promise<Arquivo | undefined> {
    if (!UUID.test(id)) return undefined;
    const linha = await selecionar().where('arquivos.id', '=', id).executeTakeFirst();
    return linha && paraArquivo(linha);
  }

  return {
    async listar(obraId): Promise<Arquivo[]> {
      if (!UUID.test(obraId)) return [];
      const linhas = await selecionar()
        .where('arquivos.obra_id', '=', obraId)
        .orderBy('arquivos.data_do_diario', 'desc')
        .orderBy('arquivos.criado_em', 'desc')
        .orderBy('arquivos.id', 'desc')
        .execute();
      return linhas.map(paraArquivo);
    },

    async listarDoDia(obraId, data): Promise<Arquivo[]> {
      if (!UUID.test(obraId) || !DATA.test(data)) return [];
      const linhas = await selecionar()
        .where('arquivos.obra_id', '=', obraId)
        .where(sql<boolean>`arquivos.data_do_diario = ${data}::date`)
        .orderBy('arquivos.criado_em', 'desc')
        .orderBy('arquivos.id', 'desc')
        .execute();
      return linhas.map(paraArquivo);
    },

    buscar,

    async criar(d): Promise<Arquivo | undefined> {
      // Confere a obra antes de gravar. A chave estrangeira composta também
      // barraria, mas o erro derrubaria a transação inteira.
      if (!UUID.test(d.obraId)) return undefined;
      const obra = await trx
        .selectFrom('obras')
        .select('id')
        .where('id', '=', d.obraId)
        .where('empresa_id', '=', empresaId)
        .executeTakeFirst();
      if (!obra) return undefined;
      const criado = await trx
        .insertInto('arquivos')
        .values({
          empresa_id: empresaId,
          obra_id: d.obraId,
          chave: d.chave,
          chave_miniatura: d.chaveMiniatura,
          tipo: d.tipo,
          tipo_miniatura: d.tipoMiniatura,
          tamanho: d.tamanho,
          tamanho_miniatura: d.tamanhoMiniatura,
          largura: d.largura,
          altura: d.altura,
          data_do_diario: d.dataDoDiario,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const arquivo = await buscar(criado.id);
      if (!arquivo) throw new Error('arquivo criado não encontrado');
      return arquivo;
    },

    async excluir(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('arquivos')
        .set({ excluido_por: sql<string>`usuario_atual()`, excluido_em: sql<Date>`now()` })
        .where('id', '=', id)
        .where('empresa_id', '=', empresaId)
        .where('excluido_em', 'is', null)
        .executeTakeFirst();
      return Number(r.numUpdatedRows) > 0;
    },

    async moverParaODia(id, data): Promise<boolean> {
      if (!UUID.test(id) || !DATA.test(data)) return false;
      const r = await trx
        .updateTable('arquivos')
        .set({ data_do_diario: data })
        .where('id', '=', id)
        .where('empresa_id', '=', empresaId)
        .where('excluido_em', 'is', null)
        .executeTakeFirst();
      return Number(r.numUpdatedRows) > 0;
    },

    async espacoUsado(): Promise<number> {
      const linha = await trx
        .selectFrom('arquivos')
        .select(sql<string>`coalesce(sum(tamanho + tamanho_miniatura), 0)`.as('total'))
        .where('empresa_id', '=', empresaId)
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
  tipo: Arquivo['tipo'];
  tipo_miniatura: Arquivo['tipoMiniatura'];
  tamanho: number;
  tamanho_miniatura: number;
  largura: number;
  altura: number;
  criado_por: string | null;
  criado_por_nome: string | null;
  criado_em: Date;
  data_do_diario: string;
}

function paraArquivo(l: LinhaArquivo): Arquivo {
  return {
    id: l.id,
    empresaId: l.empresa_id,
    obraId: l.obra_id,
    chave: l.chave,
    chaveMiniatura: l.chave_miniatura,
    tipo: l.tipo,
    tipoMiniatura: l.tipo_miniatura,
    tamanho: l.tamanho,
    tamanhoMiniatura: l.tamanho_miniatura,
    largura: l.largura,
    altura: l.altura,
    criadoPor: l.criado_por,
    criadoPorNome: l.criado_por_nome,
    criadoEm: new Date(l.criado_em),
    dataDoDiario: l.data_do_diario,
  };
}
