import { plans as T } from '@/i18n/pt-BR/plans';

/** Selo PRO: marca o que é do Pro sem esconder do Grátis (design da #75). */
export function SeloPro() {
  return (
    <span className="selo-pro" aria-label={T.proBadge.label}>
      {T.proBadge.text}
    </span>
  );
}
