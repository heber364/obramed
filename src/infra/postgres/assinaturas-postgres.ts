import { sql, type Kysely } from 'kysely';
import type { Assinatura, MudancaDaAssinatura, ResultadoDoEvento } from '@/dominio/entidades';
import type { AssinaturasRepositorio, CobrancaRepositorio, MembrosRepositorio } from '@/dominio/repositorios';
import {
  AssinaturaEmOutraSituacao,
  LimiteDoPlano,
  ObraSoConsulta,
  SoODonoMudaOPlano,
  TesteJaUsado,
} from '@/dominio/regras/planos';
import type { Trx } from './contexto';
import type { BancoObramed } from './tipos';

export function repositorioDeAssinaturas(trx: Trx, empresaId: string): AssinaturasRepositorio {
  return {
    async daEmpresa(): Promise<Assinatura> {
      const linha = await trx
        .selectFrom('assinaturas')
        .select(['plano', 'situacao', 'teste_ate', 'pago_ate'])
        .where('empresa_id', '=', empresaId)
        .executeTakeFirst();
      if (!linha) return { plano: 'free', situacao: null, testeAte: null, pagoAte: null };
      return {
        plano: linha.plano,
        situacao: linha.situacao,
        testeAte: linha.teste_ate,
        pagoAte: linha.pago_ate,
      };
    },

    async cobranca() {
      const linha = await trx
        .selectFrom('assinaturas')
        .select([
          'ciclo',
          'forma_de_pagamento',
          'final_do_cartao',
          'proxima_cobranca',
          'cobranca_pendente_id',
          'gateway',
          'gateway_assinatura_id',
        ])
        .where('empresa_id', '=', empresaId)
        .executeTakeFirst();
      return {
        ciclo: linha?.ciclo ?? null,
        formaDePagamento: linha?.forma_de_pagamento ?? null,
        finalDoCartao: linha?.final_do_cartao ?? null,
        proximaCobranca: linha?.proxima_cobranca ?? null,
        cobrancaPendenteId: linha?.cobranca_pendente_id ?? null,
        gateway: linha?.gateway ?? null,
        gatewayAssinaturaId: linha?.gateway_assinatura_id ?? null,
      };
    },

    // As três abaixo passam por funções security definer (migração 0011), que
    // conferem o dono pela sessão (app.empresa_id e app.usuario_id). Erro
    // dentro da transação: quem chama recebe o erro do domínio e a
    // transação de naEmpresa é desfeita.
    async iniciarCheckout(gateway, checkoutId, comTeste) {
      await comErrosDaCobranca(
        sql`select iniciar_checkout_do_pro(${gateway}, ${checkoutId}, ${comTeste})`.execute(trx),
      );
    },

    async iniciarTesteComPix(ciclo) {
      const r = await comErrosDaCobranca(
        sql<{ fim: Date }>`select iniciar_teste_com_pix(${ciclo}) as fim`.execute(trx),
      );
      return r.rows[0]!.fim;
    },

    async cancelar() {
      const r = await comErrosDaCobranca(sql<{ ate: Date }>`select cancelar_o_pro() as ate`.execute(trx));
      return r.rows[0]!.ate;
    },
  };
}

/** A mudança no formato que aplicar_evento_de_cobranca espera (nomes das colunas). */
function mudancaParaOBanco(m: MudancaDaAssinatura): Record<string, string | null> {
  const data = (d: Date | null | undefined) => (d == null ? null : d.toISOString());
  const saida: Record<string, string | null> = {};
  if (m.plano !== undefined) saida.plano = m.plano;
  if (m.situacao !== undefined) saida.situacao = m.situacao;
  if (m.testeAte !== undefined) saida.teste_ate = data(m.testeAte);
  if (m.pagoAte !== undefined) saida.pago_ate = data(m.pagoAte);
  if (m.proximaCobranca !== undefined) saida.proxima_cobranca = data(m.proximaCobranca);
  if (m.ciclo !== undefined) saida.ciclo = m.ciclo;
  if (m.formaDePagamento !== undefined) saida.forma_de_pagamento = m.formaDePagamento;
  if (m.finalDoCartao !== undefined) saida.final_do_cartao = m.finalDoCartao;
  if (m.cobrancaPendenteId !== undefined) saida.cobranca_pendente_id = m.cobrancaPendenteId;
  return saida;
}

/**
 * Webhook do gateway (#79). Sem sessão: a função do banco acha a empresa pela
 * assinatura ou pelo checkout e grava o evento e a mudança na mesma transação.
 */
export function repositorioDaCobranca(db: Kysely<BancoObramed>): CobrancaRepositorio {
  return {
    async aplicarEvento(e) {
      const r = await comErrosDaCobranca(
        sql<{ resultado: ResultadoDoEvento }>`
          select aplicar_evento_de_cobranca(
            ${e.gateway}, ${e.eventoId}, ${e.tipo}, ${e.checkoutId}, ${e.assinaturaId}, ${e.clienteId},
            ${JSON.stringify(mudancaParaOBanco(e.mudanca))}::jsonb
          ) as resultado`.execute(db),
      );
      return r.rows[0]!.resultado;
    },
  };
}

async function comErrosDaCobranca<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (erro) {
    throw errosDoPlano(erro);
  }
}

/**
 * Papel de quem está na sessão (#76). O RLS de membros já deixa ver só a
 * empresa do contexto; o filtro por empresa_id é a segunda camada.
 */
export function repositorioDeMembros(trx: Trx, empresaId: string, usuarioId: string): MembrosRepositorio {
  return {
    async meuPapel() {
      const linha = await trx
        .selectFrom('membros')
        .select('papel')
        .where('empresa_id', '=', empresaId)
        .where('usuario_id', '=', usuarioId)
        .executeTakeFirst();
      return linha?.papel;
    },
  };
}

/**
 * Troca os erros dos gatilhos do plano (migração 0010) pelos erros do
 * domínio, para as regras e telas não conhecerem códigos do Postgres.
 */
export function errosDoPlano(erro: unknown): unknown {
  const codigo = (erro as { code?: unknown } | null)?.code;
  if (codigo === 'OB001') return new LimiteDoPlano();
  if (codigo === 'OB002') return new ObraSoConsulta();
  if (codigo === 'OB003') return new SoODonoMudaOPlano();
  if (codigo === 'OB004') return new TesteJaUsado();
  if (codigo === 'OB005') return new AssinaturaEmOutraSituacao();
  return erro;
}
