import { sql } from 'kysely';
import type { CrewMember, DayAttendance } from '@/domain/entities';
import type { CrewRepository } from '@/domain/repositories';
import type { Trx } from './context';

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
}): CrewMember {
  return { id: l.id, name: l.nome, jobTitle: l.funcao, createdAt: l.criado_em, archivedAt: l.arquivada_em };
}

export function repositorioDaEquipe(trx: Trx, companyId: string): CrewRepository {
  async function registroDaEmpresa(registroId: string): Promise<boolean> {
    if (!UUID.test(registroId)) return false;
    const r = await trx
      .selectFrom('diario_registros')
      .select('id')
      .where('id', '=', registroId)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return r !== undefined;
  }

  async function buscar(id: string): Promise<CrewMember | undefined> {
    if (!UUID.test(id)) return undefined;
    const l = await trx
      .selectFrom('equipe_pessoas')
      .select(COLUNAS)
      .where('id', '=', id)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return l && paraPessoa(l);
  }

  async function presencasDoRegistro(registroId: string): Promise<DayAttendance[]> {
    if (!UUID.test(registroId)) return [];
    const linhas = await trx
      .selectFrom('diario_presencas as pr')
      .innerJoin('equipe_pessoas as pe', (j) =>
        j.onRef('pe.id', '=', 'pr.pessoa_id').onRef('pe.empresa_id', '=', 'pr.empresa_id'),
      )
      .select(['pr.pessoa_id', 'pr.funcao'])
      .where('pr.empresa_id', '=', companyId)
      .where('pr.registro_id', '=', registroId)
      .orderBy(sql`lower(pe.nome)`)
      .orderBy('pe.id')
      .execute();
    return linhas.map((l) => ({ memberId: l.pessoa_id, jobTitle: l.funcao }));
  }

  return {
    async list(opcoes = {}): Promise<CrewMember[]> {
      let q = trx.selectFrom('equipe_pessoas').select(COLUNAS).where('empresa_id', '=', companyId);
      if (!opcoes.withArchived) q = q.where('arquivada_em', 'is', null);
      const linhas = await q
        .orderBy(sql`lower(nome)`)
        .orderBy('id')
        .execute();
      return linhas.map(paraPessoa);
    },

    find: buscar,

    async create(dados): Promise<CrewMember> {
      const l = await trx
        .insertInto('equipe_pessoas')
        .values({ nome: dados.name, funcao: dados.jobTitle })
        .returning(COLUNAS)
        .executeTakeFirstOrThrow();
      return paraPessoa(l);
    },

    async update(id, dados): Promise<CrewMember | undefined> {
      if (!UUID.test(id)) return undefined;
      const mudancas = {
        ...(dados.name !== undefined && { nome: dados.name }),
        ...(dados.jobTitle !== undefined && { funcao: dados.jobTitle }),
      };
      if (Object.keys(mudancas).length === 0) {
        const atual = await buscar(id);
        return atual?.archivedAt === null ? atual : undefined;
      }
      const l = await trx
        .updateTable('equipe_pessoas')
        .set(mudancas)
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
        .returning(COLUNAS)
        .executeTakeFirst();
      return l && paraPessoa(l);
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

    attendanceForEntry: presencasDoRegistro,

    async saveAttendance(registroId, pessoaIds): Promise<boolean> {
      if (!(await registroDaEmpresa(registroId))) return false;
      const ids = [...new Set(pessoaIds)];
      if (!ids.every((id) => UUID.test(id))) return false;
      if (ids.length > 0) {
        const achadas = await trx
          .selectFrom('equipe_pessoas')
          .select('id')
          .where('empresa_id', '=', companyId)
          .where('id', 'in', ids)
          .execute();
        if (achadas.length !== ids.length) return false;
      }
      let apagar = trx
        .deleteFrom('diario_presencas')
        .where('empresa_id', '=', companyId)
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
              .where('empresa_id', '=', companyId)
              .where('id', 'in', ids),
          )
          .onConflict((oc) => oc.columns(['empresa_id', 'registro_id', 'pessoa_id']).doNothing())
          .execute();
      return true;
    },

    async previousAttendance(obraId, data): Promise<string[]> {
      if (!UUID.test(obraId) || !DATA.test(data)) return [];
      const ultimo = await trx
        .selectFrom('diario_registros as d')
        .select('d.id')
        .where('d.empresa_id', '=', companyId)
        .where('d.obra_id', '=', obraId)
        .where(sql<boolean>`d.data < ${data}::date`)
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
      if (!ultimo) return [];
      return (await presencasDoRegistro(ultimo.id)).map((p) => p.memberId);
    },
  };
}
