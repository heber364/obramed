import { sql, type Kysely } from 'kysely';
import type { Subscription, SubscriptionChange, EventResult } from '@/domain/entities';
import type { SubscriptionsRepository, BillingRepository, MembersRepository } from '@/domain/repositories';
import {
  SubscriptionInOtherStatus,
  PlanLimit,
  ReadOnlyProject,
  OnlyOwnerChangesPlan,
  TrialAlreadyUsed,
} from '@/domain/rules/plans';
import type { Trx } from './context';
import type { BancoObramed } from './types';

export function repositorioDeAssinaturas(trx: Trx, companyId: string): SubscriptionsRepository {
  return {
    async forCompany(): Promise<Subscription> {
      const linha = await trx
        .selectFrom('assinaturas')
        .select(['plano', 'situacao', 'teste_ate', 'pago_ate'])
        .where('empresa_id', '=', companyId)
        .executeTakeFirst();
      if (!linha) return { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
      return {
        plan: linha.plano,
        status: linha.situacao,
        trialEndsAt: linha.teste_ate,
        paidUntil: linha.pago_ate,
      };
    },

    async billing() {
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
        .where('empresa_id', '=', companyId)
        .executeTakeFirst();
      return {
        cycle: linha?.ciclo ?? null,
        paymentMethod: linha?.forma_de_pagamento ?? null,
        cardLast4: linha?.final_do_cartao ?? null,
        nextChargeAt: linha?.proxima_cobranca ?? null,
        pendingChargeId: linha?.cobranca_pendente_id ?? null,
        gateway: linha?.gateway ?? null,
        gatewaySubscriptionId: linha?.gateway_assinatura_id ?? null,
      };
    },

    // As três abaixo passam por funções security definer (migração 0011), que
    // conferem o dono pela sessão (app.empresa_id e app.usuario_id). Erro
    // dentro da transação: quem chama recebe o erro do domínio e a
    // transação de naEmpresa é desfeita.
    async startCheckout(gateway, checkoutId, comTeste) {
      await comErrosDaCobranca(
        sql`select iniciar_checkout_do_pro(${gateway}, ${checkoutId}, ${comTeste})`.execute(trx),
      );
    },

    async startPixTrial(ciclo) {
      const r = await comErrosDaCobranca(
        sql<{ fim: Date }>`select iniciar_teste_com_pix(${ciclo}) as fim`.execute(trx),
      );
      return r.rows[0]!.fim;
    },

    async cancel() {
      const r = await comErrosDaCobranca(sql<{ ate: Date }>`select cancelar_o_pro() as ate`.execute(trx));
      return r.rows[0]!.ate;
    },
  };
}

/** A mudança no formato que aplicar_evento_de_cobranca espera (nomes das colunas). */
function mudancaParaOBanco(m: SubscriptionChange): Record<string, string | null> {
  const data = (d: Date | null | undefined) => (d == null ? null : d.toISOString());
  const saida: Record<string, string | null> = {};
  if (m.plan !== undefined) saida.plano = m.plan;
  if (m.status !== undefined) saida.situacao = m.status;
  if (m.trialEndsAt !== undefined) saida.teste_ate = data(m.trialEndsAt);
  if (m.paidUntil !== undefined) saida.pago_ate = data(m.paidUntil);
  if (m.nextChargeAt !== undefined) saida.proxima_cobranca = data(m.nextChargeAt);
  if (m.cycle !== undefined) saida.ciclo = m.cycle;
  if (m.paymentMethod !== undefined) saida.forma_de_pagamento = m.paymentMethod;
  if (m.cardLast4 !== undefined) saida.final_do_cartao = m.cardLast4;
  if (m.pendingChargeId !== undefined) saida.cobranca_pendente_id = m.pendingChargeId;
  return saida;
}

/**
 * Webhook do gateway (#79). Sem sessão: a função do banco acha a empresa pela
 * assinatura ou pelo checkout e grava o evento e a mudança na mesma transação.
 */
export function repositorioDaCobranca(db: Kysely<BancoObramed>): BillingRepository {
  return {
    async applyEvent(e) {
      const r = await comErrosDaCobranca(
        sql<{ resultado: EventResult }>`
          select aplicar_evento_de_cobranca(
            ${e.gateway}, ${e.eventId}, ${e.type}, ${e.checkoutId}, ${e.subscriptionId}, ${e.customerId},
            ${JSON.stringify(mudancaParaOBanco(e.change))}::jsonb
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
export function repositorioDeMembros(trx: Trx, companyId: string, userId: string): MembersRepository {
  return {
    async myRole() {
      const linha = await trx
        .selectFrom('membros')
        .select('papel')
        .where('empresa_id', '=', companyId)
        .where('usuario_id', '=', userId)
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
  if (codigo === 'OB001') return new PlanLimit();
  if (codigo === 'OB002') return new ReadOnlyProject();
  if (codigo === 'OB003') return new OnlyOwnerChangesPlan();
  if (codigo === 'OB004') return new TrialAlreadyUsed();
  if (codigo === 'OB005') return new SubscriptionInOtherStatus();
  return erro;
}
