import type { Step } from '@/domain/rules/first-steps';

// Where each "Primeiros passos" button leads. The copy is in
// src/i18n/pt-BR/first-steps.ts.

/** Without a project yet, every step starts by creating one. */
export function stepRoutes(projectId: string | null): Record<Step, string> {
  if (!projectId) {
    const create = '/obras?nova=1';
    return { obra: create, dia: create, foto: create, link: create };
  }
  return {
    obra: '/obras?nova=1',
    dia: `/obras/${projectId}/diario/hoje`,
    foto: `/obras/${projectId}/fotos`,
    link: `/obras/${projectId}/link-do-dono`,
  };
}
