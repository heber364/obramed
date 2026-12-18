import { sql, type Kysely } from 'kysely';
import type {
  Categoria,
  Etapa,
  FiltroDeLancamentos,
  Lancamento,
  Obra,
  Sessao,
  Usuario,
} from '@/dominio/entidades';
import type { Dados, EtapasRepositorio, NovaConta, RepositoriosDaEmpresa } from '@/dominio/repositorios';
import { comEmpresa, comUsuario, type Trx } from './contexto';
import { repositorioDeArquivos } from './arquivos-postgres';
import {
  errosDoPlano,
  repositorioDaCobranca,
  repositorioDeAssinaturas,
  repositorioDeMembros,
} from './assinaturas-postgres';
import { repositorioDoDiario } from './diario-postgres';
import { repositorioDaEquipe } from './equipe-postgres';
import { leituraPublica, repositorioDeLinksDoDono } from './links-do-dono-postgres';
import type { BancoObramed } from './tipos';
import { ordemDosTotaisPorEtapa } from '@/dominio/regras/despesa-por-etapa';

// Adaptador Postgres (Kysely) das portas de src/dominio/repositorios.ts.
// É o único lugar, junto com os outros arquivos desta pasta, que conhece SQL.

export function criarDadosPostgres(db: Kysely<BancoObramed>): Dados {
  return {
    usuarios: {
      async buscarPorEmail(email): Promise<Usuario | undefined> {
        const linha = await db
          .selectFrom('usuarios')
          .select(['id', 'email', 'nome', 'senha_hash'])
          .where('email', '=', email)
          .executeTakeFirst();
        return linha && { id: linha.id, email: linha.email, nome: linha.nome, senhaHash: linha.senha_hash };
      },
    },

    sessoes: {
      async criar(s) {
        await db
          .insertInto('sessoes')
          .values({
            id_hash: s.idHash,
            usuario_id: s.usuarioId,
            empresa_id: s.empresaId,
            expira_em: s.expiraEm,
          })
          .execute();
      },
      async buscar(idHash): Promise<Sessao | undefined> {
        const linha = await db
          .selectFrom('sessoes')
          .select(['id_hash', 'usuario_id', 'empresa_id', 'expira_em'])
          .where('id_hash', '=', idHash)
          .executeTakeFirst();
        return (
          linha && {
            idHash: linha.id_hash,
            usuarioId: linha.usuario_id,
            empresaId: linha.empresa_id,
            expiraEm: new Date(linha.expira_em),
          }
        );
      },
      async remover(idHash) {
        await db.deleteFrom('sessoes').where('id_hash', '=', idHash).execute();
      },
    },

    tentativasLogin: {
      async contarDesde(chaves, desde) {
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
      async registrar(chaves) {
        if (chaves.length === 0) return;
        await db
          .insertInto('tentativas_login')
          .values(chaves.map((chave) => ({ chave })))
          .execute();
      },
      async limpar(chave) {
        await db.deleteFrom('tentativas_login').where('chave', '=', chave).execute();
      },
      async registrarEContar(chave, desde) {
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
    publico: leituraPublica(db),
    cobranca: repositorioDaCobranca(db),

    async criarConta(c: NovaConta) {
      try {
        await comEmpresa(
          { empresaId: c.empresaId, usuarioId: c.usuarioId },
          async (trx) => {
            await trx
              .insertInto('usuarios')
              .values({ id: c.usuarioId, email: c.email, nome: c.nome, senha_hash: c.senhaHash })
              .execute();
            await trx.insertInto('empresas').values({ id: c.empresaId, nome: c.nomeEmpresa }).execute();
            await trx
              .insertInto('membros')
              .values({ empresa_id: c.empresaId, usuario_id: c.usuarioId, papel: 'dono' })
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

    async empresasDoUsuario(usuarioId) {
      const linhas = await comUsuario(
        usuarioId,
        (trx) =>
          trx
            .selectFrom('membros')
            .select('empresa_id')
            .where('usuario_id', '=', usuarioId)
            .orderBy('criado_em')
            .execute(),
        db,
      );
      return linhas.map((l) => l.empresa_id);
    },

    async naEmpresa(ctx, fn) {
      try {
        return await comEmpresa(
          ctx,
          (trx) => fn(repositoriosDaEmpresa(trx, ctx.empresaId, ctx.usuarioId)),
          db,
        );
      } catch (erro) {
        // Fora da transação: depois de um erro, o Postgres não aceita mais nada nela.
        throw errosDoPlano(erro);
      }
    },
  };
}

function repositoriosDaEmpresa(trx: Trx, empresaId: string, usuarioId: string): RepositoriosDaEmpresa {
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
      .where('obras.empresa_id', '=', empresaId);
  }

  async function buscar(id: string): Promise<Obra | undefined> {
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
        .where('lancamentos.empresa_id', '=', empresaId)
        .where('lancamentos.excluido_em', 'is', null)
    );
  }

  async function buscarLancamento(id: string): Promise<Lancamento | undefined> {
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
      .where('empresa_id', '=', empresaId)
      .executeTakeFirst();
    return etapa !== undefined;
  }

  return {
    obras: {
      async listar(): Promise<Obra[]> {
        const linhas = await selecionarObras().orderBy('obras.criado_em', 'desc').execute();
        return linhas.map(paraObra);
      },
      async listarAtivas(): Promise<Obra[]> {
        const linhas = await selecionarObras()
          .where('obras.arquivada_em', 'is', null)
          .orderBy('obras.criado_em', 'desc')
          .execute();
        return linhas.map(paraObra);
      },
      async contarAtivas(): Promise<number> {
        const r = await trx
          .selectFrom('obras')
          .select((eb) => eb.fn.countAll<string>().as('total'))
          .where('empresa_id', '=', empresaId)
          .where('arquivada_em', 'is', null)
          .executeTakeFirstOrThrow();
        return Number(r.total);
      },
      buscar,
      async criar(d): Promise<Obra> {
        const { id } = await trx
          .insertInto('obras')
          .values({
            empresa_id: empresaId,
            nome: d.nome,
            endereco: d.endereco ?? null,
            inicio: d.inicio ?? null,
            valor_previsto_centavos: d.valorPrevistoCentavos ?? null,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        const obra = await buscar(id);
        if (!obra) throw new Error('obra criada não encontrada');
        return obra;
      },
      async alterar(id, d): Promise<Obra | undefined> {
        if (!UUID.test(id)) return undefined;
        const mudancas = {
          ...(d.nome !== undefined && { nome: d.nome }),
          ...(d.endereco !== undefined && { endereco: d.endereco }),
          ...(d.inicio !== undefined && { inicio: d.inicio }),
          ...(d.valorPrevistoCentavos !== undefined && { valor_previsto_centavos: d.valorPrevistoCentavos }),
        };
        if (Object.keys(mudancas).length > 0) {
          const r = await trx
            .updateTable('obras')
            .set(mudancas)
            .where('id', '=', id)
            .where('empresa_id', '=', empresaId)
            .executeTakeFirst();
          if (r.numUpdatedRows === 0n) return undefined;
        }
        return buscar(id);
      },
      async arquivar(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('obras')
          .set({ arquivada_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', empresaId)
          .where('arquivada_em', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
    },

    lancamentos: {
      async listar(filtro): Promise<Lancamento[]> {
        if (!UUID.test(filtro.obraId)) return [];
        const linhas = await selecionarLancamentos()
          .where(condicaoDoFiltro(filtro))
          .orderBy('lancamentos.data', 'desc')
          .orderBy('lancamentos.criado_em', 'desc')
          .execute();
        return linhas.map(paraLancamento);
      },
      buscar: buscarLancamento,
      async criar(d): Promise<Lancamento | undefined> {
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
        const etapaId = d.etapaId ?? null;
        if (etapaId !== null && !(await etapaEhDaObra(etapaId, d.obraId))) return undefined;
        const { id } = await trx
          .insertInto('lancamentos')
          .values({
            empresa_id: empresaId,
            obra_id: d.obraId,
            tipo: d.tipo,
            categoria: d.categoria,
            valor_centavos: d.valorCentavos,
            data: d.data,
            descricao: d.descricao ?? null,
            etapa_id: etapaId,
          })
          .returning('id')
          .executeTakeFirstOrThrow();
        return buscarLancamento(id);
      },
      async alterar(id, d): Promise<Lancamento | undefined> {
        if (!UUID.test(id)) return undefined;
        if (d.etapaId !== undefined && d.etapaId !== null) {
          const atual = await buscarLancamento(id);
          if (!atual || !(await etapaEhDaObra(d.etapaId, atual.obraId))) return undefined;
        }
        const mudancas = {
          ...(d.tipo !== undefined && { tipo: d.tipo }),
          ...(d.categoria !== undefined && { categoria: d.categoria }),
          ...(d.valorCentavos !== undefined && { valor_centavos: d.valorCentavos }),
          ...(d.data !== undefined && { data: d.data }),
          ...(d.descricao !== undefined && { descricao: d.descricao }),
          ...(d.etapaId !== undefined && { etapa_id: d.etapaId }),
        };
        if (Object.keys(mudancas).length === 0) return buscarLancamento(id);
        const r = await trx
          .updateTable('lancamentos')
          .set({ ...mudancas, alterado_por: sql<string>`usuario_atual()`, alterado_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', empresaId)
          .where('excluido_em', 'is', null)
          .executeTakeFirst();
        if (r.numUpdatedRows === 0n) return undefined;
        return buscarLancamento(id);
      },
      async excluir(id): Promise<boolean> {
        if (!UUID.test(id)) return false;
        const r = await trx
          .updateTable('lancamentos')
          .set({ excluido_por: sql<string>`usuario_atual()`, excluido_em: sql<Date>`now()` })
          .where('id', '=', id)
          .where('empresa_id', '=', empresaId)
          .where('excluido_em', 'is', null)
          .executeTakeFirst();
        return r.numUpdatedRows > 0n;
      },
      async totaisPorCategoria(filtro) {
        if (!UUID.test(filtro.obraId)) return [];
        const linhas = await trx
          .selectFrom('lancamentos')
          .select((eb) => [
            'lancamentos.tipo',
            'lancamentos.categoria',
            eb.fn.countAll<string>().as('quantidade'),
            eb.fn.sum<string>('lancamentos.valor_centavos').as('total'),
          ])
          .where('lancamentos.empresa_id', '=', empresaId)
          .where('lancamentos.excluido_em', 'is', null)
          .where(condicaoDoFiltro(filtro))
          .groupBy(['lancamentos.tipo', 'lancamentos.categoria'])
          .orderBy('lancamentos.tipo')
          .orderBy('lancamentos.categoria')
          .execute();
        return linhas.map((l) => ({
          tipo: l.tipo,
          categoria: l.categoria as Categoria,
          quantidade: Number(l.quantidade),
          totalCentavos: Number(l.total),
        }));
      },
      async totaisPorEtapa(filtro) {
        if (!UUID.test(filtro.obraId)) return [];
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
          .where('lancamentos.empresa_id', '=', empresaId)
          .where('lancamentos.excluido_em', 'is', null)
          .where(condicaoDoFiltro({ ...filtro, tipo: 'despesa' }))
          .groupBy(['lancamentos.etapa_id', 'etapa.nome', 'etapa.ordem', 'etapa.arquivada_em'])
          .execute();
        return linhas
          .map((l) => ({
            etapaId: l.etapa_id,
            nome: l.nome,
            ordem: l.ordem,
            arquivada: l.arquivada_em !== null,
            quantidade: Number(l.quantidade),
            totalCentavos: Number(l.total),
          }))
          .sort(ordemDosTotaisPorEtapa);
      },
      async etapaDaUltimaDespesa(obraId) {
        if (!UUID.test(obraId)) return null;
        const ultima = await trx
          .selectFrom('lancamentos')
          .leftJoin('etapas as etapa', (j) =>
            j
              .onRef('etapa.id', '=', 'lancamentos.etapa_id')
              .onRef('etapa.empresa_id', '=', 'lancamentos.empresa_id'),
          )
          .select(['lancamentos.etapa_id', 'etapa.arquivada_em'])
          .where('lancamentos.empresa_id', '=', empresaId)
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
    etapas: repositorioDeEtapas(trx, empresaId),
    diario: repositorioDoDiario(trx, empresaId),
    equipe: repositorioDaEquipe(trx, empresaId),
    arquivos: repositorioDeArquivos(trx, empresaId),
    linksDoDono: repositorioDeLinksDoDono(trx, empresaId),
    assinatura: repositorioDeAssinaturas(trx, empresaId),
    membros: repositorioDeMembros(trx, empresaId, usuarioId),
  };
}

function repositorioDeEtapas(trx: Trx, empresaId: string): EtapasRepositorio {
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
      .where('etapas.empresa_id', '=', empresaId)
      .where('etapas.arquivada_em', 'is', null);
  }

  async function listar(obraId: string): Promise<Etapa[]> {
    if (!UUID.test(obraId)) return [];
    const linhas = await selecionarEtapas()
      .where('etapas.obra_id', '=', obraId)
      .orderBy('etapas.ordem')
      .orderBy('etapas.criado_em')
      .execute();
    return linhas.map(paraEtapa);
  }

  async function buscar(id: string): Promise<Etapa | undefined> {
    if (!UUID.test(id)) return undefined;
    const linha = await selecionarEtapas().where('etapas.id', '=', id).executeTakeFirst();
    return linha && paraEtapa(linha);
  }

  return {
    listar,
    buscar,
    async salvarLista(obraId, lista) {
      if (!UUID.test(obraId)) return undefined;
      const obra = await trx
        .selectFrom('obras')
        .select('id')
        .where('id', '=', obraId)
        .where('empresa_id', '=', empresaId)
        .executeTakeFirst();
      if (!obra) return undefined;

      // Trava as etapas da obra até o fim da transação: duas pessoas salvando
      // a lista ao mesmo tempo ficam uma depois da outra.
      const atuais = await trx
        .selectFrom('etapas')
        .select(['id', 'nome', 'peso', 'ordem'])
        .where('obra_id', '=', obraId)
        .where('empresa_id', '=', empresaId)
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
          .where('empresa_id', '=', empresaId)
          .where('id', 'in', tirar)
          .execute();
      }

      for (const [ordem, e] of lista.entries()) {
        const atual = e.id === undefined ? undefined : porId.get(e.id);
        if (!atual) {
          await trx
            .insertInto('etapas')
            .values({ empresa_id: empresaId, obra_id: obraId, nome: e.nome, ordem, peso: e.peso })
            .execute();
        } else if (atual.nome !== e.nome || atual.peso !== e.peso || atual.ordem !== ordem) {
          await trx
            .updateTable('etapas')
            .set({
              nome: e.nome,
              peso: e.peso,
              ordem,
              alterado_por: sql<string>`usuario_atual()`,
              alterado_em: sql<Date>`now()`,
            })
            .where('id', '=', atual.id)
            .where('empresa_id', '=', empresaId)
            .execute();
        }
      }
      return listar(obraId);
    },

    async atualizarAndamento(id, percentual, esperado) {
      if (!UUID.test(id)) return undefined;
      // "for update": a leitura do valor de antes e a gravação ficam juntas,
      // sem outra pessoa mudar a etapa no meio.
      const antes = await trx
        .selectFrom('etapas')
        .select('percentual_concluido')
        .where('id', '=', id)
        .where('empresa_id', '=', empresaId)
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
          .where('empresa_id', '=', empresaId)
          .execute();
        await trx
          .insertInto('etapas_historico')
          .values({ empresa_id: empresaId, etapa_id: id, de, para: percentual })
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
      return { situacao, etapa };
    },

    async historico(etapaId) {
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
        .where('etapas_historico.empresa_id', '=', empresaId)
        .where('etapas_historico.etapa_id', '=', etapaId)
        .orderBy('etapas_historico.criado_em', 'desc')
        .execute();
      return linhas.map((l) => ({
        id: l.id,
        etapaId: l.etapa_id,
        de: l.de,
        para: l.para,
        criadoPor: l.criado_por,
        criadoPorNome: l.criado_por_nome,
        criadoEm: new Date(l.criado_em),
      }));
    },
  };
}

// Obra, período, tipo e categoria, para a lista e os totais. Cada valor vai
// como parâmetro; nada do filtro entra no texto do SQL.
function condicaoDoFiltro(filtro: FiltroDeLancamentos) {
  const partes = [sql`lancamentos.obra_id = ${filtro.obraId}`];
  if (filtro.de !== undefined) partes.push(sql`lancamentos.data >= ${filtro.de}`);
  if (filtro.ate !== undefined) partes.push(sql`lancamentos.data <= ${filtro.ate}`);
  if (filtro.tipo !== undefined) partes.push(sql`lancamentos.tipo = ${filtro.tipo}`);
  if (filtro.categoria !== undefined) partes.push(sql`lancamentos.categoria = ${filtro.categoria}`);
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

function paraObra(l: LinhaObra): Obra {
  return {
    id: l.id,
    empresaId: l.empresa_id,
    nome: l.nome,
    endereco: l.endereco,
    inicio: l.inicio,
    valorPrevistoCentavos: l.valor_previsto_centavos === null ? null : Number(l.valor_previsto_centavos),
    criadaPor: l.criada_por,
    criadaPorNome: l.criada_por_nome,
    criadoEm: new Date(l.criado_em),
    arquivadaEm: l.arquivada_em === null ? null : new Date(l.arquivada_em),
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

function paraLancamento(l: LinhaLancamento): Lancamento {
  return {
    id: l.id,
    empresaId: l.empresa_id,
    obraId: l.obra_id,
    tipo: l.tipo,
    // O banco só aceita as categorias do tipo (check na migração 0003).
    categoria: l.categoria as Categoria,
    valorCentavos: Number(l.valor_centavos),
    data: l.data,
    descricao: l.descricao,
    etapaId: l.etapa_id,
    etapaNome: l.etapa_id === null ? null : l.etapa_nome,
    criadoPor: l.criado_por,
    criadoPorNome: l.criado_por_nome,
    criadoEm: new Date(l.criado_em),
    alteradoPor: l.alterado_por,
    alteradoPorNome: l.alterado_por_nome,
    alteradoEm: l.alterado_em === null ? null : new Date(l.alterado_em),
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

function paraEtapa(l: LinhaEtapa): Etapa {
  return {
    id: l.id,
    empresaId: l.empresa_id,
    obraId: l.obra_id,
    nome: l.nome,
    ordem: l.ordem,
    peso: l.peso,
    percentualConcluido: l.percentual_concluido,
    alteradoPor: l.alterado_por,
    alteradoPorNome: l.alterado_por_nome,
    alteradoEm: l.alterado_em === null ? null : new Date(l.alterado_em),
  };
}

// Usado nos testes para conferir que o contexto não vaza entre transações.
export async function empresaAtualForaDeTransacao(db: Kysely<BancoObramed>): Promise<string | null> {
  const r = await sql<{ empresa: string | null }>`select empresa_atual() as empresa`.execute(db);
  return r.rows[0]?.empresa ?? null;
}
