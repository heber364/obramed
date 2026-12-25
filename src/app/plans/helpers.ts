import { plans as T } from '@/i18n/pt-BR/plans';
import type { PlanAction } from '@/domain/rules/my-plan';
import { TRIAL_DAYS, PHOTOS_PER_PROJECT_ON_FREE, ACTIVE_PROJECTS_ON_FREE } from '@/domain/rules/plans';

// Pro invite and free-plan helpers (marketing in issues 76 and 79, screens in
// issue 75). The words are in src/i18n/pt-BR/plans.ts; the numbers come from
// the domain constants, so they change in one place only.

export type InvitationReason = 'obras' | 'fotos' | 'etapas' | 'pesos' | 'pdf' | 'despesa-por-etapa';

export interface InvitationText {
  title: string;
  text: string;
  /** Shown to whoever cannot subscribe (admin and member), in place of the buttons. */
  withoutPermission: string;
}

export const INVITATIONS: Record<InvitationReason, InvitationText> = {
  obras: {
    title: T.invites.projects.title(ACTIVE_PROJECTS_ON_FREE),
    text: T.invites.projects.text(ACTIVE_PROJECTS_ON_FREE),
    withoutPermission: T.invites.projects.noPermission,
  },
  fotos: {
    title: T.invites.photos.title(PHOTOS_PER_PROJECT_ON_FREE),
    text: T.invites.photos.text(PHOTOS_PER_PROJECT_ON_FREE),
    withoutPermission: T.invites.photos.noPermission,
  },
  etapas: {
    title: T.invites.stages.title,
    text: T.invites.stages.text,
    withoutPermission: T.invites.stages.noPermission,
  },
  pesos: {
    title: T.invites.weights.title,
    text: T.invites.weights.text,
    withoutPermission: T.invites.weights.noPermission,
  },
  // Issue 105: title from marketing, text from design, both approved by Héber on 18/12.
  'despesa-por-etapa': {
    title: T.invites.expenseByStage.title,
    text: T.invites.expenseByStage.text,
    withoutPermission: T.invites.expenseByStage.noPermission,
  },
  // Provisional text from the dev (issue 74): marketing still has to write this invite.
  pdf: {
    title: T.invites.pdf.title,
    text: T.invites.pdf.text,
    withoutPermission: T.invites.pdf.noPermission,
  },
};

/** The main button: try while the company has not used the trial; then, subscribe. */
export function invitationButton(trialUsed: boolean): string {
  return trialUsed ? T.subscribePro : T.startTrial(TRIAL_DAYS);
}

/** Faltam poucas fotos: o aviso aparece a partir daqui. */
export const PHOTOS_NOTICE_FROM = 5;

export function missingPhotosNotice(missing: number): string {
  return T.photosLeft(missing);
}

export const READ_ONLY = T.readOnly;

/** Photo refused because the project reached the Free limit (server and screen). */
export const PLAN_PHOTOS_MESSAGE = T.photoLimit;

/** My plan route (issue 76). */
export const PLAN_ROUTE = '/plano';

/** Where the My plan button leads. The screens of each action are the billing ones (issue 79). */
export function actionPath(action: PlanAction): string {
  return `${PLAN_ROUTE}/${action}`;
}

/** How many photos still fit in the project; `null` means no limit. Counts the ones being uploaded. */
export function photoSlots(limit: number | null, stored: number, uploading: number): number | null {
  if (limit === null) return null;
  return Math.max(0, limit - stored - uploading);
}

/** How many are left to show the "N photos left" notice; `null` when it is not time. */
export function photosUntilNotice(limit: number | null, stored: number): number | null {
  if (limit === null) return null;
  const missing = limit - stored;
  return missing > 0 && missing <= PHOTOS_NOTICE_FROM ? missing : null;
}
