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
import type { ObramedDatabase } from './types';

export function subscriptionsRepository(trx: Trx, companyId: string): SubscriptionsRepository {
  return {
    async forCompany(): Promise<Subscription> {
      const row = await trx
        .selectFrom('assinaturas')
        .select(['plano', 'situacao', 'teste_ate', 'pago_ate'])
        .where('empresa_id', '=', companyId)
        .executeTakeFirst();
      if (!row) return { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
      return {
        plan: row.plano,
        status: row.situacao,
        trialEndsAt: row.teste_ate,
        paidUntil: row.pago_ate,
      };
    },

    async billing() {
      const row = await trx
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
        cycle: row?.ciclo ?? null,
        paymentMethod: row?.forma_de_pagamento ?? null,
        cardLast4: row?.final_do_cartao ?? null,
        nextChargeAt: row?.proxima_cobranca ?? null,
        pendingChargeId: row?.cobranca_pendente_id ?? null,
        gateway: row?.gateway ?? null,
        gatewaySubscriptionId: row?.gateway_assinatura_id ?? null,
      };
    },

    // The three below go through security definer functions (migration 0011), which
    // check the owner by the session (app.empresa_id and app.usuario_id). The error
    // comes inside the transaction: the caller receives the domain error and the
    // forCompany transaction is rolled back.
    async startCheckout(gateway, checkoutId, withTrial) {
      await withBillingErrors(
        sql`select iniciar_checkout_do_pro(${gateway}, ${checkoutId}, ${withTrial})`.execute(trx),
      );
    },

    async linkPixSubscription(gateway, customerId, subscriptionId, cycle) {
      await withBillingErrors(
        sql`select link_pix_subscription(${gateway}, ${customerId}, ${subscriptionId}, ${cycle})`.execute(
          trx,
        ),
      );
    },

    async startTrial() {
      const r = await withBillingErrors(sql<{ end: Date }>`select start_pro_trial() as "end"`.execute(trx));
      return r.rows[0]!.end;
    },

    async startPixTrial(cycle) {
      const r = await withBillingErrors(
        sql<{ fim: Date }>`select iniciar_teste_com_pix(${cycle}) as fim`.execute(trx),
      );
      return r.rows[0]!.fim;
    },

    async cancel() {
      const r = await withBillingErrors(sql<{ ate: Date }>`select cancelar_o_pro() as ate`.execute(trx));
      return r.rows[0]!.ate;
    },
  };
}

/** The change in the format that aplicar_evento_de_cobranca expects (column names). */
function changeToDb(m: SubscriptionChange): Record<string, string | null> {
  const date = (d: Date | null | undefined) => (d == null ? null : d.toISOString());
  const output: Record<string, string | null> = {};
  if (m.plan !== undefined) output.plano = m.plan;
  if (m.status !== undefined) output.situacao = m.status;
  if (m.trialEndsAt !== undefined) output.teste_ate = date(m.trialEndsAt);
  if (m.paidUntil !== undefined) output.pago_ate = date(m.paidUntil);
  if (m.nextChargeAt !== undefined) output.proxima_cobranca = date(m.nextChargeAt);
  if (m.cycle !== undefined) output.ciclo = m.cycle;
  if (m.paymentMethod !== undefined) output.forma_de_pagamento = m.paymentMethod;
  if (m.cardLast4 !== undefined) output.final_do_cartao = m.cardLast4;
  if (m.pendingChargeId !== undefined) output.cobranca_pendente_id = m.pendingChargeId;
  return output;
}

/**
 * Gateway webhook (#79). No session: the database function finds the company by
 * subscription or checkout and records the event and the change in the same
 * transaction.
 */
export function billingRepository(db: Kysely<ObramedDatabase>): BillingRepository {
  return {
    async applyEvent(e) {
      const r = await withBillingErrors(
        sql<{ resultado: EventResult }>`
          select aplicar_evento_de_cobranca(
            ${e.gateway}, ${e.eventId}, ${e.type}, ${e.checkoutId}, ${e.subscriptionId}, ${e.customerId},
            ${JSON.stringify(changeToDb(e.change))}::jsonb
          ) as resultado`.execute(db),
      );
      return r.rows[0]!.resultado;
    },
  };
}

async function withBillingErrors<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (error) {
    throw planErrors(error);
  }
}

/**
 * Role of whoever is in the session (#76). The members RLS already shows only
 * the context company; the empresa_id filter is the second layer.
 */
export function membersRepository(trx: Trx, companyId: string, userId: string): MembersRepository {
  return {
    async myRole() {
      const row = await trx
        .selectFrom('membros')
        .select('papel')
        .where('empresa_id', '=', companyId)
        .where('usuario_id', '=', userId)
        .executeTakeFirst();
      return row?.papel;
    },
  };
}

/**
 * Replaces the plan trigger errors (migration 0010) with domain errors, so rules
 * and screens do not know Postgres codes.
 */
export function planErrors(error: unknown): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === 'OB001') return new PlanLimit();
  if (code === 'OB002') return new ReadOnlyProject();
  if (code === 'OB003') return new OnlyOwnerChangesPlan();
  if (code === 'OB004') return new TrialAlreadyUsed();
  if (code === 'OB005') return new SubscriptionInOtherStatus();
  return error;
}
