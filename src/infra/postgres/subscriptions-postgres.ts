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
        .selectFrom('subscriptions')
        .select(['plan', 'status', 'trial_ends_at', 'paid_until'])
        .where('company_id', '=', companyId)
        .executeTakeFirst();
      if (!row) return { plan: 'free', status: null, trialEndsAt: null, paidUntil: null };
      return {
        plan: row.plan,
        status: row.status,
        trialEndsAt: row.trial_ends_at,
        paidUntil: row.paid_until,
      };
    },

    async billing() {
      const row = await trx
        .selectFrom('subscriptions')
        .select([
          'cycle',
          'payment_method',
          'card_last4',
          'next_charge_at',
          'pending_charge_id',
          'gateway',
          'gateway_subscription_id',
        ])
        .where('company_id', '=', companyId)
        .executeTakeFirst();
      return {
        cycle: row?.cycle ?? null,
        paymentMethod: row?.payment_method ?? null,
        cardLast4: row?.card_last4 ?? null,
        nextChargeAt: row?.next_charge_at ?? null,
        pendingChargeId: row?.pending_charge_id ?? null,
        gateway: row?.gateway ?? null,
        gatewaySubscriptionId: row?.gateway_subscription_id ?? null,
      };
    },

    // The three below go through security definer functions (migration 0011), which
    // check the owner by the session (app.company_id and app.user_id). The error
    // comes inside the transaction: the caller receives the domain error and the
    // forCompany transaction is rolled back.
    async startCheckout(gateway, checkoutId) {
      await withBillingErrors(sql`select start_pro_checkout(${gateway}, ${checkoutId})`.execute(trx));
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

    async cancel() {
      const r = await withBillingErrors(sql<{ ate: Date }>`select cancel_pro() as ate`.execute(trx));
      return r.rows[0]!.ate;
    },
  };
}

/** The change in the format that apply_billing_event expects (column names). */
function changeToDb(m: SubscriptionChange): Record<string, string | null> {
  const date = (d: Date | null | undefined) => (d == null ? null : d.toISOString());
  const output: Record<string, string | null> = {};
  if (m.plan !== undefined) output.plan = m.plan;
  if (m.status !== undefined) output.status = m.status;
  if (m.trialEndsAt !== undefined) output.trial_ends_at = date(m.trialEndsAt);
  if (m.paidUntil !== undefined) output.paid_until = date(m.paidUntil);
  if (m.nextChargeAt !== undefined) output.next_charge_at = date(m.nextChargeAt);
  if (m.cycle !== undefined) output.cycle = m.cycle;
  if (m.paymentMethod !== undefined) output.payment_method = m.paymentMethod;
  if (m.cardLast4 !== undefined) output.card_last4 = m.cardLast4;
  if (m.pendingChargeId !== undefined) output.pending_charge_id = m.pendingChargeId;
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
          select apply_billing_event(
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
 * the context company; the company_id filter is the second layer.
 */
export function membersRepository(trx: Trx, companyId: string, userId: string): MembersRepository {
  return {
    async myRole() {
      const row = await trx
        .selectFrom('members')
        .select('role')
        .where('company_id', '=', companyId)
        .where('user_id', '=', userId)
        .executeTakeFirst();
      return row?.role;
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
