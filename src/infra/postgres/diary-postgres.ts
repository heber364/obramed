import { sql } from 'kysely';
import type { DiaryEntry, DiaryEntryResult } from '@/domain/entities';
import type { DiaryRepository } from '@/domain/repositories';
import type { Trx } from './context';

// Adaptador Postgres do diário de obra (#14). Mesmo padrão dos outros
// repositórios: o RLS é a primeira camada e o filtro por empresa_id aqui é a
// segunda.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;

/** Código do Postgres para violação de restrição única. */
const VIOLACAO_DE_UNICIDADE = '23505';

export function repositorioDoDiario(trx: Trx, companyId: string): DiaryRepository {
  function selecionar() {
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

  async function buscarPorId(id: string): Promise<DiaryEntry | undefined> {
    const linha = await selecionar().where('diario_registros.id', '=', id).executeTakeFirst();
    return linha && paraRegistro(linha);
  }

  async function obraDaEmpresa(obraId: string): Promise<boolean> {
    if (!UUID.test(obraId)) return false;
    const obra = await trx
      .selectFrom('obras')
      .select('id')
      .where('id', '=', obraId)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return obra !== undefined;
  }

  return {
    async list(obraId, pagina = {}): Promise<DiaryEntry[]> {
      if (!UUID.test(obraId)) return [];
      if (pagina.before !== undefined && !DATA.test(pagina.before)) return [];
      const limite = Math.min(Math.max(Math.trunc(pagina.limit ?? LIMITE_PADRAO), 1), LIMITE_MAXIMO);
      let consulta = selecionar().where('diario_registros.obra_id', '=', obraId);
      if (pagina.before !== undefined)
        consulta = consulta.where(sql<boolean>`diario_registros.data < ${pagina.before}::date`);
      const linhas = await consulta.orderBy('diario_registros.data', 'desc').limit(limite).execute();
      return linhas.map(paraRegistro);
    },

    async findByDate(obraId, data): Promise<DiaryEntry | undefined> {
      if (!UUID.test(obraId) || !DATA.test(data)) return undefined;
      const linha = await selecionar()
        .where('diario_registros.obra_id', '=', obraId)
        .where(sql<boolean>`diario_registros.data = ${data}::date`)
        .executeTakeFirst();
      return linha && paraRegistro(linha);
    },

    async create(d): Promise<DiaryEntryResult | undefined> {
      // Confere a obra antes de gravar. A chave estrangeira composta também
      // barraria, mas o erro derrubaria a transação inteira.
      if (!(await obraDaEmpresa(d.projectId))) return undefined;
      // "on conflict do nothing": se duas pessoas salvam o mesmo dia ao mesmo
      // tempo, a segunda recebe "dia já registrado" sem erro.
      const criado = await trx
        .insertInto('diario_registros')
        .values({
          empresa_id: companyId,
          obra_id: d.projectId,
          data: d.date,
          clima: d.weather,
          equipe: d.crewSize,
          servicos: d.services,
        })
        .onConflict((oc) => oc.constraint('diario_um_por_dia').doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!criado) return { status: 'dia_ja_registrado' };
      const registro = await buscarPorId(criado.id);
      if (!registro) throw new Error('registro criado não encontrado');
      return { status: 'salvo', entry: registro };
    },

    async update(id, d): Promise<DiaryEntryResult | undefined> {
      if (!UUID.test(id)) return undefined;
      const atual = await buscarPorId(id);
      if (!atual) return undefined;
      const mudancas = {
        ...(d.date !== undefined && { data: d.date }),
        ...(d.weather !== undefined && { clima: d.weather }),
        ...(d.crewSize !== undefined && { equipe: d.crewSize }),
        ...(d.services !== undefined && { servicos: d.services }),
      };
      if (Object.keys(mudancas).length === 0) return { status: 'salvo', entry: atual };

      // Trocar a data pode bater na restrição única. O ponto de salvamento
      // deixa desfazer só este UPDATE, sem perder o resto da transação.
      await sql`savepoint diario_alterar`.execute(trx);
      try {
        await trx
          .updateTable('diario_registros')
          .set({ ...mudancas, alterado_por: sql<string>`usuario_atual()`, alterado_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .execute();
      } catch (erro) {
        if ((erro as { code?: string }).code !== VIOLACAO_DE_UNICIDADE) throw erro;
        await sql`rollback to savepoint diario_alterar`.execute(trx);
        return { status: 'dia_ja_registrado' };
      }
      await sql`release savepoint diario_alterar`.execute(trx);
      const registro = await buscarPorId(id);
      if (!registro) throw new Error('registro alterado não encontrado');
      return { status: 'salvo', entry: registro };
    },
  };
}

interface LinhaRegistro {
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

function paraRegistro(l: LinhaRegistro): DiaryEntry {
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
