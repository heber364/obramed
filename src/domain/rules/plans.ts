import type { Subscription, Role } from '../entities';

// Free and Pro plans (#75). The numbers live here, in one place, and the database
// mirrors the ones it also checks (migration 0010: active_project_limit and the grace
// in current_plan). An integration test checks both sides.

export type Plan = 'free' | 'pro';

/** Active projects on Free. On Pro, no limit. Decided by Héber on 18/12. */
export const ACTIVE_PROJECTS_ON_FREE = 3;

/** Photos per project on Free (design of #75, 18/12). On Pro, only the space quota. */
export const PHOTOS_PER_PROJECT_ON_FREE = 30;

/** Pro trial days (marketing proposal, 18/12). Billing turns it on. */
export const TRIAL_DAYS = 14;

/** Days after paid_until during which Pro still holds (payment delay). */
export const GRACE_DAYS = 3;

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The plan in force now. Pro only with a trial that is up to date, or with an
 * up-to-date payment plus the grace. The same calculation as current_plan in the database.
 */
export function currentPlan(a: Subscription, now: Date): Plan {
  if (a.plan !== 'pro') return 'free';
  const t = now.getTime();
  if (a.status === 'teste' && a.trialEndsAt !== null && a.trialEndsAt.getTime() > t) return 'pro';
  // Canceled holds until the end of the paid period, with no grace (#79).
  const grace = a.status === 'cancelada' ? 0 : GRACE_DAYS * ONE_DAY_MS;
  if (a.paidUntil !== null && a.paidUntil.getTime() + grace > t) return 'pro';
  return 'free';
}

/**
 * Only the account owner tries, subscribes, pays or cancels Pro (#76). Someone
 * who is not in the company (undefined) cannot either.
 */
export function canChangePlan(role: Role | undefined): boolean {
  return role === 'dono';
}

/** Active projects the plan allows; `null` means no limit. */
export function projectLimit(plan: Plan): number | null {
  return plan === 'pro' ? null : ACTIVE_PROJECTS_ON_FREE;
}

/**
 * Tying an expense to a stage and seeing the total per stage is Pro only (decision
 * by Héber on 18/12, issue 105). Going back to Free keeps the links already saved.
 */
export function hasExpenseByStage(plan: Plan): boolean {
  return plan === 'pro';
}

/** Photos per project the plan allows; `null` means no limit (only the quota). */
export function photoLimitPerProject(plan: Plan): number | null {
  return plan === 'pro' ? null : PHOTOS_PER_PROJECT_ON_FREE;
}

/**
 * Projects that become read-only: the active ones beyond the limit, in order of
 * creation (the oldest stays editable). It only happens when Pro ends, and
 * nothing is deleted. The same calculation as project_is_read_only in the database.
 */
export function readOnlyProjects(
  active: readonly { id: string; createdAt: Date }[],
  limit: number | null,
): Set<string> {
  if (limit === null) return new Set();
  const inOrder = [...active].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  return new Set(inOrder.slice(limit).map((o) => o.id));
}

/**
 * The database refused to create or unarchive a project beyond the plan limit
 * (error OB001). It happens when two requests run together: the server count let
 * both through, the database lock let only one.
 */
export class PlanLimit extends Error {
  constructor() {
    super('limite de obras do plano');
    this.name = 'LimiteDoPlano';
  }
}

/** The database refused to change a project that is read-only (error OB002). */
export class ReadOnlyProject extends Error {
  constructor() {
    super('obra só para consulta');
    this.name = 'ObraSoConsulta';
  }
}

/** Whoever changed the plan is not the account owner (database error OB003). */
export class OnlyOwnerChangesPlan extends Error {
  constructor() {
    super('só o dono da conta muda o plano');
    this.name = 'SoODonoMudaOPlano';
  }
}

/** The account already used the Pro trial (error OB004). */
export class TrialAlreadyUsed extends Error {
  constructor() {
    super('o teste do Pro já foi usado');
    this.name = 'TesteJaUsado';
  }
}

/** The subscription is not in a status that allows the request (error OB005). */
export class SubscriptionInOtherStatus extends Error {
  constructor() {
    super('a assinatura não permite este pedido agora');
    this.name = 'AssinaturaEmOutraSituacao';
  }
}
