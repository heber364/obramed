import { plans as T } from '@/i18n/pt-BR/plans';

/** PRO badge: marks what belongs to Pro without hiding it from Free (design of issue 75). */
export function ProBadge() {
  return (
    <span className="selo-pro" aria-label={T.proBadge.label}>
      {T.proBadge.text}
    </span>
  );
}
