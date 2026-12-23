import type { Passo } from '@/domain/rules/first-steps';

// Where each "Primeiros passos" button leads. The copy is in
// src/i18n/pt-BR/first-steps.ts.

/** Without a project yet, every step starts by creating one. */
export function rotasDosPassos(obraId: string | null): Record<Passo, string> {
  if (!obraId) {
    const criar = '/obras?nova=1';
    return { obra: criar, dia: criar, foto: criar, link: criar };
  }
  return {
    obra: '/obras?nova=1',
    dia: `/obras/${obraId}/diario/hoje`,
    foto: `/obras/${obraId}/fotos`,
    link: `/obras/${obraId}/link-do-dono`,
  };
}
