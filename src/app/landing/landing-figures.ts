import { PRO_PRICES } from '@/domain/rules/billing';
import { ACTIVE_PROJECTS_ON_FREE, PHOTOS_PER_PROJECT_ON_FREE, TRIAL_DAYS } from '@/domain/rules/plans';
import { formatReais } from '@/lib/money';
import type { LandingFigures } from '@/i18n/pt-BR/landing';

/** "799,00" -> "799"; "79,90" stays. Whole prices read better without cents. */
function reais(cents: number): string {
  return cents % 100 === 0 ? String(cents / 100) : formatReais(cents);
}

/** The numbers of the landing text, always read from the domain constants. */
export function landingFigures(): LandingFigures {
  return {
    freeProjects: ACTIVE_PROJECTS_ON_FREE,
    freePhotos: PHOTOS_PER_PROJECT_ON_FREE,
    trialDays: TRIAL_DAYS,
    monthly: reais(PRO_PRICES.mensal),
    yearly: reais(PRO_PRICES.anual),
    saving: reais(12 * PRO_PRICES.mensal - PRO_PRICES.anual),
  };
}
