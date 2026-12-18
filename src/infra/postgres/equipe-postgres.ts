import { sql } from 'kysely';
import type { PessoaDaEquipe, PresencaDoDia } from '@/dominio/entidades';
import type { EquipeRepositorio } from '@/dominio/repositorios';
import type { Trx } from './contexto';

// Adaptador Postgres da equipe da conta e de quem veio em cada dia (#73).
// Mesmo padrão dos outros repositórios: o RLS é a primeira camada e o filtro
// por empresa_id aqui é a segunda.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

const COLUNAS = ['id', 'nome', 'funcao', 'criado_em', 'arquivada_em'] as const;

function paraPessoa(l: {
  id: string;
  nome: string;
  funcao: string;
  criado_em: Date;
  arquivada_em: Date | null;
}): PessoaDaEquipe {
  return { id: l.id, nome: l.nome, funcao: l.funcao, criadoEm: l.criado_em, arquivadaEm: l.arquivada_em };
}

export function repositorioDaEquipe(trx: Trx, empresaId: string): EquipeRepositorio {
  async function registroDaEmpresa(registroId: string): Promise<boolean> {
    if (!UUID.test(registroId)) return false;
    const r = await trx
      .selectFrom('diario_registros')
      .select('id')
      .where('id', '=', registroId)
      .where('empresa_id', '=', empresaId)
      .executeTakeFirst();
    return r !== undefined;
  }

  async function buscar(id: string): Promise<PessoaDaEquipe | undefined> {
    if (!UUID.test(id)) return undefined;
    const l = await trx
      .selectFrom('equipe_pessoas')
      .select(COLUNAS)
      .where('id', '=', id)
      .where('empresa_id', '=', empresaId)
      .executeTakeFirst();
    return l && paraPessoa(l);
  }

  async function presencasDoRegistro(registroId: string): Promise<PresencaDoDia[]> {
    if (!UUID.test(registroId)) return [];
    const linhas = await trx
      .selectFrom('diario_presencas as pr')
      .innerJoin('equipe_pessoas as pe', (j) =>
        j.onRef('pe.id', '=', 'pr.pessoa_id').onRef('pe.empresa_id', '=', 'pr.empresa_id'),
      )
      .select(['pr.pessoa_id', 'pr.funcao'])
      .where('pr.empresa_id', '=', empresaId)
      .where('pr.registro_id', '=', registroId)
      .orderBy(sql`lower(pe.nome)`)
      .orderBy('pe.id')
      .execute();
    return linhas.map((l) => ({ pessoaId: l.pessoa_id, funcao: l.funcao }));
  }

  return {
    async listar(opcoes = {}): Promise<PessoaDaEquipe[]> {
      let q = trx.selectFrom('equipe_pessoas').select(COLUNAS).where('empresa_id', '=', empresaId);
      if (!opcoes.comArquivadas) q = q.where('arquivada_em', 'is', null);
      const linhas = await q
        .orderBy(sql`lower(nome)`)
        .orderBy('id')
        .execute();
      return linhas.map(paraPessoa);
    },

    buscar,

    async criar(dados): Promise<PessoaDaEquipe> {
      const l = await trx
        .insertInto('equipe_pessoas')
        .values({ nome: dados.nome, funcao: dados.funcao })
        .returning(COLUNAS)
        .executeTakeFirstOrThrow();
      return paraPessoa(l);
    },

    async alterar(id, dados): Promise<PessoaDaEquipe | undefined> {
      if (!UUID.test(id)) return undefined;
      const mudancas = {
        ...(dados.nome !== undefined && { nome: dados.nome }),
        ...(dados.funcao !== undefined && { funcao: dados.funcao }),
      };
      if (Object.keys(mudancas).length === 0) {
        const atual = await buscar(id);
        return atual?.arquivadaEm === null ? atual : undefined;
      }
      const l = await trx
        .updateTable('equipe_pessoas')
        .set(mudancas)
        .where('id', '=', id)
        .where('empresa_id', '=', empresaId)
        .where('arquivada_em', 'is', null)
        .returning(COLUNAS)
        .executeTakeFirst();
      return l && paraPessoa(l);
    },

    async arquivar(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('equipe_pessoas')
        .set({ arquivada_em: new Date() })
        .where('id', '=', id)
        .where('empresa_id', '=', empresaId)
        .where('arquivada_em', 'is', null)
        .executeTakeFirst();
      return r.numUpdatedRows > 0n;
    },

    async porDeVolta(id): Promise<boolean> {
      if (!UUID.test(id)) return false;
      const r = await trx
        .updateTable('equipe_pessoas')
        .set({ arquivada_em: null })
        .where('id', '=', id)
        .where('empresa_id', '=', empresaId)
        .where('arquivada_em', 'is not', null)
        .executeTakeFirst();
      return r.numUpdatedRows > 0n;
    },

    presencasDoRegistro,

    async salvarPresencas(registroId, pessoaIds): Promise<boolean> {
      if (!(await registroDaEmpresa(registroId))) return false;
      const ids = [...new Set(pessoaIds)];
      if (!ids.every((id) => UUID.test(id))) return false;
      if (ids.length > 0) {
        const achadas = await trx
          .selectFrom('equipe_pessoas')
          .select('id')
          .where('empresa_id', '=', empresaId)
          .where('id', 'in', ids)
          .execute();
        if (achadas.length !== ids.length) return false;
      }
      let apagar = trx
        .deleteFrom('diario_presencas')
        .where('empresa_id', '=', empresaId)
        .where('registro_id', '=', registroId);
      if (ids.length > 0) apagar = apagar.where('pessoa_id', 'not in', ids);
      await apagar.execute();
      if (ids.length > 0)
        await trx
          .insertInto('diario_presencas')
          .columns(['registro_id', 'pessoa_id', 'funcao'])
          .expression((eb) =>
            eb
              .selectFrom('equipe_pessoas')
              .select([sql<string>`${registroId}::uuid`.as('registro_id'), 'id', 'funcao'])
              .where('empresa_id', '=', empresaId)
              .where('id', 'in', ids),
          )
          .onConflict((oc) => oc.columns(['empresa_id', 'registro_id', 'pessoa_id']).doNothing())
          .execute();
      return true;
    },

    async presencasAnteriores(obraId, data): Promise<string[]> {
      if (!UUID.test(obraId) || !DATA.test(data)) return [];
      const ultimo = await trx
        .selectFrom('diario_registros as d')
        .select('d.id')
        .where('d.empresa_id', '=', empresaId)
        .where('d.obra_id', '=', obraId)
        .where(sql<boolean>`d.data < ${data}::date`)
        .where(({ exists, selectFrom }) =>
          exists(
            selectFrom('diario_presencas as pr')
              .select('pr.pessoa_id')
              .whereRef('pr.registro_id', '=', 'd.id')
              .where('pr.empresa_id', '=', empresaId),
          ),
        )
        .orderBy('d.data', 'desc')
        .limit(1)
        .executeTakeFirst();
      if (!ultimo) return [];
      return (await presencasDoRegistro(ultimo.id)).map((p) => p.pessoaId);
    },
  };
}
