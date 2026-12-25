import { sql, type Kysely } from 'kysely';
import type { Category, Stage, EntryFilter, Entry, Project, Session, User } from '@/domain/entities';
import type { Data, StagesRepository, NewAccount, CompanyRepositories } from '@/domain/repositories';
import { comEmpresa, comUsuario, type Trx } from './context';
import { repositorioDeArquivos } from './files-postgres';
import {
  errosDoPlano,
  repositorioDaCobranca,
  repositorioDeAssinaturas,
  repositorioDeMembros,
} from './subscriptions-postgres';
import { repositorioDoDiario } from './diary-postgres';
import { repositorioDaEquipe } from './crew-postgres';
import { leituraPublica, repositorioDeLinksDoDono } from './owner-links-postgres';
import type { BancoObramed } from './types';
import { orderOfTotalsByStage } from '@/domain/rules/expense-by-stage';

// Adaptador Postgres (Kysely) das portas de src/domain/repositories.ts.
// É o único lugar, junto com os outros arquivos desta pasta, que conhece SQL.

export function criarDadosPostgres(db: Kysely<BancoObramed>): Data {
  return {
    users: {
      async findByEmail(email): Promise<User | undefined> {
        const linha = await db
          .selectFrom('usuarios')
          .select(['id', 'email', 'nome', 'senha_hash'])
          .where('email', '=', email)
          .executeTakeFirst();
        return (
          linha && { id: linha.id, email: linha.email, name: linha.nome, passwordHash: linha.senha_hash }
        );
      },
    },

    sessions: {
      async create(s) {
        await db
          .insertInto('sessoes')
          .values({
            id_hash: s.idHash,
            usuario_id: s.userId,
            empresa_id: s.companyId,
            expira_em: s.expiresAt,
          })
          .execute();
      },
      async find(idHash): Promise<Session | undefined> {
        const linha = await db
          .selectFrom('sessoes')
          .select(['id_hash', 'usuario_id', 'empresa_id', 'expira_em'])
          .where('id_hash', '=', idHash)
          .executeTakeFirst();
        return (
          linha && {
            idHash: linha.id_hash,
            userId: linha.usuario_id,
            companyId: linha.empresa_id,
            expiresAt: new Date(linha.expira_em),
          }
        );
      },
      async remove(idHash) {
        await db.deleteFrom('sessoes').where('id_hash', '=', idHash).execute();
      },
    },

    loginAttempts: {
      async countSince(chaves, desde) {
        const contagem: Record<string, number> = Object.fromEntries(chaves.map((c) => [c, 0]));
        if (chaves.length === 0) return contagem;
        const linhas = await db
          .selectFrom('tentativas_login')
          .select(['chave', (eb) => eb.fn.countAll<string>().as('total')])
          .where('chave', 'in', chaves)
          .where('criado_em', '>', desde)
          .groupBy('chave')
          .execute();
        for (const l of linhas) contagem[l.chave] = Number(l.total);
        return contagem;
      },
      async record(chaves) {
        if (chaves.length === 0) return;
        await db
          .insertInto('tentativas_login')
          .values(chaves.map((chave) => ({ chave })))
          .execute();
      },
      async clear(chave) {
        await db.deleteFrom('tentativas_login').where('chave', '=', chave).execute();
      },
      async recordAndCount(chave, desde) {
        return db.transaction().execute(async (trx) => {
          await trx
            .deleteFrom('tentativas_login')
            .where('chave', '=', chave)
            .where('criado_em', '<=', desde)
            .execute();
          await trx.insertInto('tentativas_login').values({ chave }).execute();
          const linha = await trx
            .selectFrom('tentativas_login')
            .select((eb) => eb.fn.countAll<string>().as('total'))
            .where('chave', '=', chave)
            .where('criado_em', '>', desde)
            .executeTakeFirstOrThrow();
          return Number(linha.total);
        });
      },
    },
    publicReader: leituraPublica(db),
    billing: repositorioDaCobranca(db),

    async createAccount(c: NewAccount) {
      try {
        await comEmpresa(
          { companyId: c.companyId, userId: c.userId },
          async (trx) => {
            await trx
              .insertInto('usuarios')
              .values({ id: c.userId, email: c.email, nome: c.name, senha_hash: c.passwordHash })
              .execute();
            await trx.insertInto('empresas').values({ id: c.companyId, nome: c.companyName }).execute();
            await trx
              .insertInto('membros')
              .values({ empresa_id: c.companyId, usuario_id: c.userId, papel: 'dono' })
              .execute();
          },
          db,
        );
        return 'criada';
      } catch (erro) {
        // 23505 = violação de unicidade: o e-mail já tem conta.
        if ((erro as { code?: string }).code === '23505') return 'email_em_uso';
        throw erro;
      }
    },

    async companiesOfUser(userId) {
      const linhas = await comUsuario(
        userId,
        (trx) =>
          trx
            .selectFrom('membros')
            .select('empresa_id')
            .where('usuario_id', '=', userId)
            .orderBy('criado_em')
            .execute(),
        db,
      );
      return linhas.map((l) => l.empresa_id);
    },

    async forCompany(ctx, fn) {
      try {
        return await comEmpresa(ctx, (trx) => fn(repositoriosDaEmpresa(trx, ctx.companyId, ctx.userId)), db);
      } catch (erro) {
        // Fora da transação: depois de um erro, o Postgres não aceita mais nada nela.
        throw errosDoPlano(erro);
      }
    },
  };
}

function repositoriosDaEmpresa(trx: Trx, companyId: string, userId: string): CompanyRepositories {
  // O filtro por empresa_id aqui é a segunda camada. A primeira é o RLS, que
  // barra mesmo que este WHERE seja esquecido. As duas juntas deixam o
  // adaptador correto até num banco sem RLS.
  function selecionarObras() {
    return trx
      .selectFrom('obras')
      .leftJoin('usuarios', 'usuarios.id', 'obras.criada_por')
      .select([
        'obras.id',
        'obras.empresa_id',
        'obras.nome',
        'obras.endereco',
        sql<string | null>`to_char(obras.inicio, 'YYYY-MM-DD')`.as('inicio'),
        'obras.valor_previsto_centavos',
        'obras.criada_por',
        'usuarios.nome as criada_por_nome',
        'obras.criado_em',
        'obras.arquivada_em',
      ])
      .where('obras.empresa_id', '=', companyId);
  }

  async function buscar(id: string): Promise<Project | undefined> {
    if (!UUID.test(id)) return undefined;
    const linha = await selecionarObras().where('obras.id', '=', id).executeTakeFirst();
    return linha && paraObra(linha);
  }

  function selecionarLancamentos() {
    return (
      trx
        .selectFrom('lancamentos')
        .leftJoin('usuarios as criador', 'criador.id', 'lancamentos.criado_por')
        .leftJoin('usuarios as alterador', 'alterador.id', 'lancamentos.alterado_por')
        // Etapa arquivada continua com nome: a despesa não perde a etapa (issue 105).
        .leftJoin('etapas as etapa', (j) =>
          j
            .onRef('etapa.id', '=', 'lancamentos.etapa_id')
            .onRef('etapa.empresa_id', '=', 'lancamentos.empresa_id'),
        )
        .select([
          'lancamentos.id',
          'lancamentos.empresa_id',
          'lancamentos.obra_id',
          'lancamentos.tipo',
          'lancamentos.categoria',
          'lancamentos.valor_centavos',
          sql<string>`to_char(lancamentos.data, 'YYYY-MM-DD')`.as('data'),
          'lancamentos.descricao',
          'lancamentos.etapa_id',
          'etapa.nome as etapa_nome',
          'lancamentos.criado_por',
          'criador.nome as criado_por_nome',
          'lancamentos.criado_em',
          'lancamentos.alterado_por',
          'alterador.nome as alterado_por_nome',
          'lancamentos.alterado_em',
        ])
        .where('lancamentos.empresa_id', '=', companyId)
        .where('lancamentos.excluido_em', 'is', null)
    );
  }

  async function buscarLancamento(id: string): Promise<Entry | undefined> {
    if (!UUID.test(id)) return undefined;
    const linha = await selecionarLancamentos().where('lancamentos.id', '=', id).executeTakeFirst();
    return linha && paraLancamento(linha);
  }

  /**
   * A etapa é da obra (ativa ou arquivada)? A chave estrangeira composta da
   * 0012 também barraria, mas o erro derrubaria a transação inteira.
   */
  async function etapaEhDaObra(etapaId: string, obraId: string): Promise<boolean> {
    if (!UUID.test(etapaId)) return false;
    const etapa = await trx
      .selectFrom('etapas')
      .select('id')
      .where('id', '=', etapaId)
      .where('obra_id', '=', obraId)
      .where('empresa_id', '=', companyId)
      .executeTakeFirst();
    return etapa !== undefined;
  }

  return {
    projects: {
      async list(): Promise<Project[]> {
        const linhas = await selecionarObras().orderBy('obras.criado_em', 'desc').execute();
        return linhas.map(paraObra);
      },
      async listActive(): Promise<Project[]> {
        const linhas = await selecionarObras()
          .where('obras.arquivada_em', 'is', null)
          .orderBy('obras.criado_em', 'desc')
          .execute();
        return linhas.map(paraObra);
      },
      async countActive(): Promise<number> {
        const r = await trx
          .selectFrom('obras')
          .select((eb) => eb.fn.countAll<string>().as('total'))
          .where('empresa_id', '=', companyId)
          .where('arquivada_em', 'is', null)
          .executeTakeFirstOrThrow();
        return Number(r.total);
      },
      find: buscar,
      async create(d): Promise<Project> {
        const { id } = await trx
          .insertInto('obras')
          .values({
            empresa_id: companyId,
            nome: d.name,
            endereco: d.address ?? null,
            inicio: d.startDate ?? null,
            valor_previsto_centavos: d.plannedValueCents ?? null,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        const obra = await buscar(id);
        if (!obra) throw new Error('obra criada não encontrada');
        return obra;
      },
      async update(id, d): Promise<Project | undefined> {
        if (!UUID.test(id)) return undefined;
        const mudancas = {
          ...(d.name !== undefined && { nome: d.name }),
          ...(d.address !== undefined && { endereco: d.address }),
          ...(d.startDate !== undefined && { inicio: d.startDate }),
          ...(d.plannedValueCents !== undefined && { valor_previsto_centavos: d.plannedValueCents }),
        };
        if (Object.keys(mudancas).length > 0) {
          const r = await trx
            .updateTable('obras')
            .set(mudancas)
            .where('id', '=', id)
            .where('empresa_id', '=', companyId)
            .executeTakeFirst();
          if (r.numUpdatedRows === 0n) return undefined;
        }
        return buscar(id);
      },
      async archive(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('obras')
          .set({ arquivada_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .where('arquivada_em', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
    },

    entries: {
      async list(filtro): Promise<Entry[]> {
        if (!UUID.test(filtro.projectId)) return [];
        const linhas = await selecionarLancamentos()
          .where(condicaoDoFiltro(filtro))
          .orderBy('lancamentos.data', 'desc')
          .orderBy('lancamentos.criado_em', 'desc')
          .execute();
        return linhas.map(paraLancamento);
      },
      find: buscarLancamento,
      async create(d): Promise<Entry | undefined> {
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
        const etapaId = d.stageId ?? null;
        if (etapaId !== null && !(await etapaEhDaObra(etapaId, d.projectId))) return undefined;
        const { id } = await trx
          .insertInto('lancamentos')
          .values({
            empresa_id: companyId,
            obra_id: d.projectId,
            tipo: d.type,
            categoria: d.category,
            valor_centavos: d.amountCents,
            data: d.date,
            descricao: d.description ?? null,
            etapa_id: etapaId,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        return buscarLancamento(id);
      },
      async update(id, d): Promise<Entry | undefined> {
        if (!UUID.test(id)) return undefined;
        if (d.stageId !== undefined && d.stageId !== null) {
          const atual = await buscarLancamento(id);
          if (!atual || !(await etapaEhDaObra(d.stageId, atual.projectId))) return undefined;
        }
        const mudancas = {
          ...(d.type !== undefined && { tipo: d.type }),
          ...(d.category !== undefined && { categoria: d.category }),
          ...(d.amountCents !== undefined && { valor_centavos: d.amountCents }),
          ...(d.date !== undefined && { data: d.date }),
          ...(d.description !== undefined && { descricao: d.description }),
          ...(d.stageId !== undefined && { etapa_id: d.stageId }),
        };
        if (Object.keys(mudancas).length === 0) return buscarLancamento(id);
        const r = await trx
          .updateTable('lancamentos')
          .set({ ...mudancas, alterado_por: sql<string>`usuario_atual()`, alterado_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .where('excluido_em', 'is', null)
          .executeTakeFirst();
        if (r.numUpdatedRows === 0n) return undefined;
        return buscarLancamento(id);
      },
      async delete(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('lancamentos')
          .set({ excluido_por: sql<string>`usuario_atual()`, excluido_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .where('excluido_em', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
      async totalsByCategory(filtro) {
        if (!UUID.test(filtro.projectId)) return [];
        const linhas = await trx
          .selectFrom('lancamentos')
          .select((eb) => [
            'lancamentos.tipo',
            'lancamentos.categoria',
            eb.fn.countAll<string>().as('quantidade'),
            eb.fn.sum<string>('lancamentos.valor_centavos').as('total'),
          ])
          .where('lancamentos.empresa_id', '=', companyId)
          .where('lancamentos.excluido_em', 'is', null)
          .where(condicaoDoFiltro(filtro))
          .groupBy(['lancamentos.tipo', 'lancamentos.categoria'])
          .orderBy('lancamentos.tipo')
          .orderBy('lancamentos.categoria')
          .execute();
        return linhas.map((l) => ({
          type: l.tipo,
          category: l.categoria as Category,
          count: Number(l.quantidade),
          totalCents: Number(l.total),
        }));
      },
      async totalsByStage(filtro) {
        if (!UUID.test(filtro.projectId)) return [];
        const linhas = await trx
          .selectFrom('lancamentos')
          .leftJoin('etapas as etapa', (j) =>
            j
              .onRef('etapa.id', '=', 'lancamentos.etapa_id')
              .onRef('etapa.empresa_id', '=', 'lancamentos.empresa_id'),
          )
          .select((eb) => [
            'lancamentos.etapa_id',
            'etapa.nome',
            'etapa.ordem',
            'etapa.arquivada_em',
            eb.fn.countAll<string>().as('quantidade'),
            eb.fn.sum<string>('lancamentos.valor_centavos').as('total'),
          ])
          .where('lancamentos.empresa_id', '=', companyId)
          .where('lancamentos.excluido_em', 'is', null)
          .where(condicaoDoFiltro({ ...filtro, type: 'despesa' }))
          .groupBy(['lancamentos.etapa_id', 'etapa.nome', 'etapa.ordem', 'etapa.arquivada_em'])
          .execute();
        return linhas
          .map((l) => ({
            stageId: l.etapa_id,
            name: l.nome,
            position: l.ordem,
            archived: l.arquivada_em !== null,
            count: Number(l.quantidade),
            totalCents: Number(l.total),
          }))
          .sort(orderOfTotalsByStage);
      },
      async lastExpenseStage(obraId) {
        if (!UUID.test(obraId)) return null;
        const ultima = await trx
          .selectFrom('lancamentos')
          .leftJoin('etapas as etapa', (j) =>
            j
              .onRef('etapa.id', '=', 'lancamentos.etapa_id')
              .onRef('etapa.empresa_id', '=', 'lancamentos.empresa_id'),
          )
          .select(['lancamentos.etapa_id', 'etapa.arquivada_em'])
          .where('lancamentos.empresa_id', '=', companyId)
          .where('lancamentos.obra_id', '=', obraId)
          .where('lancamentos.tipo', '=', 'despesa')
          .where('lancamentos.excluido_em', 'is', null)
          .orderBy('lancamentos.criado_em', 'desc')
          .limit(1)
          .executeTakeFirst();
        if (!ultima || ultima.arquivada_em !== null) return null;
        return ultima.etapa_id;
      },
    },
    stages: repositorioDeEtapas(trx, companyId),
    diary: repositorioDoDiario(trx, companyId),
    crew: repositorioDaEquipe(trx, companyId),
    photos: repositorioDeArquivos(trx, companyId),
    ownerLinks: repositorioDeLinksDoDono(trx, companyId),
    subscription: repositorioDeAssinaturas(trx, companyId),
    members: repositorioDeMembros(trx, companyId, userId),
  };
}

function repositorioDeEtapas(trx: Trx, companyId: string): StagesRepository {
  function selecionarEtapas() {
    return trx
      .selectFrom('etapas')
      .leftJoin('usuarios as alterador', 'alterador.id', 'etapas.alterado_por')
      .select([
        'etapas.id',
        'etapas.empresa_id',
        'etapas.obra_id',
        'etapas.nome',
        'etapas.ordem',
        'etapas.peso',
        'etapas.percentual_concluido',
        'etapas.alterado_por',
        'alterador.nome as alterado_por_nome',
        'etapas.alterado_em',
      ])
      .where('etapas.empresa_id', '=', companyId)
      .where('etapas.arquivada_em', 'is', null);
  }

  async function listar(obraId: string): Promise<Stage[]> {
    if (!UUID.test(obraId)) return [];
    const linhas = await selecionarEtapas()
      .where('etapas.obra_id', '=', obraId)
      .orderBy('etapas.ordem')
      .orderBy('etapas.criado_em')
      .execute();
    return linhas.map(paraEtapa);
  }

  async function buscar(id: string): Promise<Stage | undefined> {
    if (!UUID.test(id)) return undefined;
    const linha = await selecionarEtapas().where('etapas.id', '=', id).executeTakeFirst();
    return linha && paraEtapa(linha);
  }

  return {
    list: listar,
    find: buscar,
    async saveList(obraId, lista) {
      if (!UUID.test(obraId)) return undefined;
      const obra = await trx
        .selectFrom('obras')
        .select('id')
        .where('id', '=', obraId)
        .where('empresa_id', '=', companyId)
        .executeTakeFirst();
      if (!obra) return undefined;

      // Trava as etapas da obra até o fim da transação: duas pessoas salvando
      // a lista ao mesmo tempo ficam uma depois da outra.
      const atuais = await trx
        .selectFrom('etapas')
        .select(['id', 'nome', 'peso', 'ordem'])
        .where('obra_id', '=', obraId)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
        .forUpdate()
        .execute();
      const porId = new Map(atuais.map((e) => [e.id, e] as const));

      // Confere tudo antes de mudar qualquer coisa.
      const mantidas = lista.flatMap((e) => (e.id === undefined ? [] : [e.id]));
      if (new Set(mantidas).size !== mantidas.length) return undefined;
      if (mantidas.some((id) => !porId.has(id))) return undefined;

      const tirar = atuais.map((e) => e.id).filter((id) => !mantidas.includes(id));
      if (tirar.length > 0) {
        await trx
          .updateTable('etapas')
          .set({ arquivada_por: sql<string>`usuario_atual()`, arquivada_em: sql<Date>`now()` })
          .where('empresa_id', '=', companyId)
          .where('id', 'in', tirar)
          .execute();
      }

      for (const [ordem, e] of lista.entries()) {
        const atual = e.id === undefined ? undefined : porId.get(e.id);
        if (!atual) {
          await trx
            .insertInto('etapas')
            .values({ empresa_id: companyId, obra_id: obraId, nome: e.name, ordem, peso: e.weight })
            .execute();
        } else if (atual.nome !== e.name || atual.peso !== e.weight || atual.ordem !== ordem) {
          await trx
            .updateTable('etapas')
            .set({
              nome: e.name,
              peso: e.weight,
              ordem,
              alterado_por: sql<string>`usuario_atual()`,
              alterado_em: sql<Date>`now()`,
            })
            .where('id', '=', atual.id)
            .where('empresa_id', '=', companyId)
            .execute();
        }
      }
      return listar(obraId);
    },

    async updateProgress(id, percentual, esperado) {
      if (!UUID.test(id)) return undefined;
      // "for update": a leitura do valor de antes e a gravação ficam juntas,
      // sem outra pessoa mudar a etapa no meio.
      const antes = await trx
        .selectFrom('etapas')
        .select('percentual_concluido')
        .where('id', '=', id)
        .where('empresa_id', '=', companyId)
        .where('arquivada_em', 'is', null)
        .forUpdate()
        .executeTakeFirst();
      if (!antes) return undefined;
      const de = antes.percentual_concluido;

      if ((esperado === undefined || esperado === de) && de !== percentual) {
        await trx
          .updateTable('etapas')
          .set({
            percentual_concluido: percentual,
            alterado_por: sql<string>`usuario_atual()`,
            alterado_em: sql<Date>`now()`,
          })
          .where('id', '=', id)
          .where('empresa_id', '=', companyId)
          .execute();
        await trx
          .insertInto('etapas_historico')
          .values({ empresa_id: companyId, etapa_id: id, de, para: percentual })
          .execute();
      }

      const etapa = await buscar(id);
      if (!etapa) return undefined;
      const situacao =
        esperado !== undefined && esperado !== de
          ? 'mudou_antes'
          : de === percentual
            ? 'sem_mudanca'
            : 'salvo';
      return { status: situacao, stage: etapa };
    },

    async history(etapaId) {
      if (!UUID.test(etapaId)) return [];
      const linhas = await trx
        .selectFrom('etapas_historico')
        .leftJoin('usuarios', 'usuarios.id', 'etapas_historico.criado_por')
        .select([
          'etapas_historico.id',
          'etapas_historico.etapa_id',
          'etapas_historico.de',
          'etapas_historico.para',
          'etapas_historico.criado_por',
          'usuarios.nome as criado_por_nome',
          'etapas_historico.criado_em',
        ])
        .where('etapas_historico.empresa_id', '=', companyId)
        .where('etapas_historico.etapa_id', '=', etapaId)
        .orderBy('etapas_historico.criado_em', 'desc')
        .execute();
      return linhas.map((l) => ({
        id: l.id,
        stageId: l.etapa_id,
        from: l.de,
        to: l.para,
        createdBy: l.criado_por,
        createdByName: l.criado_por_nome,
        createdAt: new Date(l.criado_em),
      }));
    },
  };
}

// Obra, período, tipo e categoria, para a lista e os totais. Cada valor vai
// como parâmetro; nada do filtro entra no texto do SQL.
function condicaoDoFiltro(filtro: EntryFilter) {
  const partes = [sql`lancamentos.obra_id = ${filtro.projectId}`];
  if (filtro.from !== undefined) partes.push(sql`lancamentos.data >= ${filtro.from}`);
  if (filtro.to !== undefined) partes.push(sql`lancamentos.data <= ${filtro.to}`);
  if (filtro.type !== undefined) partes.push(sql`lancamentos.tipo = ${filtro.type}`);
  if (filtro.category !== undefined) partes.push(sql`lancamentos.categoria = ${filtro.category}`);
  return sql<boolean>`${sql.join(partes, sql` and `)}`;
}

// Ids vêm de URL e formulário: um texto que não é uuid faria o Postgres
// lançar erro de sintaxe. Tratamos como "não existe".
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface LinhaObra {
  id: string;
  empresa_id: string;
  nome: string;
  endereco: string | null;
  inicio: string | null;
  valor_previsto_centavos: string | null;
  criada_por: string | null;
  criada_por_nome: string | null;
  criado_em: Date;
  arquivada_em: Date | null;
}

function paraObra(l: LinhaObra): Project {
  return {
    id: l.id,
    companyId: l.empresa_id,
    name: l.nome,
    address: l.endereco,
    startDate: l.inicio,
    plannedValueCents: l.valor_previsto_centavos === null ? null : Number(l.valor_previsto_centavos),
    createdBy: l.criada_por,
    createdByName: l.criada_por_nome,
    createdAt: new Date(l.criado_em),
    archivedAt: l.arquivada_em === null ? null : new Date(l.arquivada_em),
  };
}

interface LinhaLancamento {
  id: string;
  empresa_id: string;
  obra_id: string;
  tipo: 'despesa' | 'receita';
  categoria: string;
  valor_centavos: string;
  data: string;
  descricao: string | null;
  etapa_id: string | null;
  etapa_nome: string | null;
  criado_por: string | null;
  criado_por_nome: string | null;
  criado_em: Date;
  alterado_por: string | null;
  alterado_por_nome: string | null;
  alterado_em: Date | null;
}

function paraLancamento(l: LinhaLancamento): Entry {
  return {
    id: l.id,
    companyId: l.empresa_id,
    projectId: l.obra_id,
    type: l.tipo,
    // O banco só aceita as categorias do tipo (check na migração 0003).
    category: l.categoria as Category,
    amountCents: Number(l.valor_centavos),
    date: l.data,
    description: l.descricao,
    stageId: l.etapa_id,
    stageName: l.etapa_id === null ? null : l.etapa_nome,
    createdBy: l.criado_por,
    createdByName: l.criado_por_nome,
    createdAt: new Date(l.criado_em),
    updatedBy: l.alterado_por,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.alterado_em === null ? null : new Date(l.alterado_em),
  };
}

interface LinhaEtapa {
  id: string;
  empresa_id: string;
  obra_id: string;
  nome: string;
  ordem: number;
  peso: number;
  percentual_concluido: number;
  alterado_por: string | null;
  alterado_por_nome: string | null;
  alterado_em: Date | null;
}

function paraEtapa(l: LinhaEtapa): Stage {
  return {
    id: l.id,
    companyId: l.empresa_id,
    projectId: l.obra_id,
    name: l.nome,
    position: l.ordem,
    weight: l.peso,
    percentComplete: l.percentual_concluido,
    updatedBy: l.alterado_por,
    updatedByName: l.alterado_por_nome,
    updatedAt: l.alterado_em === null ? null : new Date(l.alterado_em),
  };
}

// Usado nos testes para conferir que o contexto não vaza entre transações.
export async function empresaAtualForaDeTransacao(db: Kysely<BancoObramed>): Promise<string | null> {
  const r = await sql<{ empresa: string | null }>`select empresa_atual() as empresa`.execute(db);
  return r.rows[0]?.empresa ?? null;
}
