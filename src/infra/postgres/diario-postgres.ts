import { sql } from 'kysely';
import type { RegistroDoDiario, ResultadoDoRegistro } from '@/dominio/entidades';
import type { DiarioRepositorio } from '@/dominio/repositorios';
import type { Trx } from './contexto';

// Adaptador Postgres do diário de obra (#14). Mesmo padrão dos outros
// repositórios: o RLS é a primeira camada e o filtro por empresa_id aqui é a
// segunda.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const LIMITE_PADRAO = 20;
const LIMITE_MAXIMO = 100;

/** Código do Postgres para violação de restrição única. */
const VIOLACAO_DE_UNICIDADE = '23505';

export function repositorioDoDiario(trx: Trx, empresaId: string): DiarioRepositorio {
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
      .where('diario_registros.empresa_id', '=', empresaId);
  }

  async function buscarPorId(id: string): Promise<RegistroDoDiario | undefined> {
    const linha = await selecionar().where('diario_registros.id', '=', id).executeTakeFirst();
    return linha && paraRegistro(linha);
  }

  async function obraDaEmpresa(obraId: string): Promise<boolean> {
    if (!UUID.test(obraId)) return false;
    const obra = await trx
      .selectFrom('obras')
      .select('id')
      .where('id', '=', obraId)
      .where('empresa_id', '=', empresaId)
      .executeTakeFirst();
    return obra !== undefined;
  }

  return {
    async listar(obraId, pagina = {}): Promise<RegistroDoDiario[]> {
      if (!UUID.test(obraId)) return [];
      if (pagina.antesDe !== undefined && !DATA.test(pagina.antesDe)) return [];
      const limite = Math.min(Math.max(Math.trunc(pagina.limite ?? LIMITE_PADRAO), 1), LIMITE_MAXIMO);
      let consulta = selecionar().where('diario_registros.obra_id', '=', obraId);
      if (pagina.antesDe !== undefined)
        consulta = consulta.where(sql<boolean>`diario_registros.data < ${pagina.antesDe}::date`);
      const linhas = await consulta.orderBy('diario_registros.data', 'desc').limit(limite).execute();
      return linhas.map(paraRegistro);
    },

    async buscarPorData(obraId, data): Promise<RegistroDoDiario | undefined> {
      if (!UUID.test(obraId) || !DATA.test(data)) return undefined;
      const linha = await selecionar()
        .where('diario_registros.obra_id', '=', obraId)
        .where(sql<boolean>`diario_registros.data = ${data}::date`)
        .executeTakeFirst();
      return linha && paraRegistro(linha);
    },

    async criar(d): Promise<ResultadoDoRegistro | undefined> {
      // Confere a obra antes de gravar. A chave estrangeira composta também
      // barraria, mas o erro derrubaria a transação inteira.
      if (!(await obraDaEmpresa(d.obraId))) return undefined;
      // "on conflict do nothing": se duas pessoas salvam o mesmo dia ao mesmo
      // tempo, a segunda recebe "dia já registrado" sem erro.
      const criado = await trx
        .insertInto('diario_registros')
        .values({
          empresa_id: empresaId,
          obra_id: d.obraId,
          data: d.data,
          clima: d.clima,
          equipe: d.equipe,
          servicos: d.servicos,
        })
        .onConflict((oc) => oc.constraint('diario_um_por_dia').doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!criado) return { situacao: 'dia_ja_registrado' };
      const registro = await buscarPorId(criado.id);
      if (!registro) throw new Error('registro criado não encontrado');
      return { situacao: 'salvo', registro };
    },

    async alterar(id, d): Promise<ResultadoDoRegistro | undefined> {
      if (!UUID.test(id)) return undefined;
      const atual = await buscarPorId(id);
      if (!atual) return undefined;
      const mudancas = {
        ...(d.data !== undefined && { data: d.data }),
        ...(d.clima !== undefined && { clima: d.clima }),
        ...(d.equipe !== undefined && { equipe: d.equipe }),
        ...(d.servicos !== undefined && { servicos: d.servicos }),
      };
      if (Object.keys(mudancas).length === 0) return { situacao: 'salvo', registro: atual };

      // Trocar a data pode bater na restrição única. O ponto de salvamento
      // deixa desfazer só este UPDATE, sem perder o resto da transação.
      await sql`savepoint diario_alterar`.execute(trx);
      try {
        await trx
          .updateTable('diario_registros')
          .set({ ...mudancas, alterado_por: sql<string>`usuario_atual()`, alterado_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', empresaId)
          .execute();
      } catch (erro) {
        if ((erro as { code?: string }).code !== VIOLACAO_DE_UNICIDADE) throw erro;
        await sql`rollback to savepoint diario_alterar`.execute(trx);
        return { situacao: 'dia_ja_registrado' };
      }
      await sql`release savepoint diario_alterar`.execute(trx);
      const registro = await buscarPorId(id);
      if (!registro) throw new Error('registro alterado não encontrado');
      return { situacao: 'salvo', registro };
    },
  };
}

interface LinhaRegistro {
  id: string;
  empresa_id: string;
  obra_id: string;
  data: string;
  clima: RegistroDoDiario['clima'];
  equipe: number;
  servicos: string;
  criado_por: string | null;
  criado_por_nome: string | null;
  criado_em: Date;
  alterado_por: string | null;
  alterado_por_nome: string | null;
  alterado_em: Date | null;
}

function paraRegistro(l: LinhaRegistro): RegistroDoDiario {
  return {
    id: l.id,
    empresaId: l.empresa_id,
    obraId: l.obra_id,
    data: l.data,
    clima: l.clima,
    equipe: l.equipe,
    servicos: l.servicos,
    criadoPor: l.criado_por,
    criadoPorNome: l.criado_por_nome,
    criadoEm: new Date(l.criado_em),
    alteradoPor: l.alterado_por,
    alteradoPorNome: l.alterado_por_nome,
    alteradoEm: l.alterado_em === null ? null : new Date(l.alterado_em),
  };
}
