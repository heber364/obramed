// Which bar tab is marked, read from the address (issue 128). The bar lives
// in the project layout and only shows on the five screens that always had it:
// Início, Financeiro, Diário, Avanço and Fotos (which marks Início). On the other
// project screens (edit, crew, report...) it does not show.

export type ProjectScreen = 'inicio' | 'financeiro' | 'diario' | 'avanco';

const SCREENS: Record<string, ProjectScreen> = {
  financeiro: 'financeiro',
  diario: 'diario',
  avanco: 'avanco',
  fotos: 'inicio',
};

/**
 * Receives the segments below /obras/[id] (useSelectedLayoutSegments) and
 * returns the marked tab, or null when the bar does not show. Next's internal
 * segments (__PAGE__, __DEFAULT__) and the groups in parentheses do not
 * count.
 */
export function projectScreen(segments: readonly string[] | null): ProjectScreen | null {
  if (!segments) return null;
  const path = segments.filter((s) => !s.startsWith('__') && !(s.startsWith('(') && s.endsWith(')')));
  if (path.length === 0) return 'inicio';
  if (path.length > 1) return null;
  const [screen] = path;
  return screen && Object.hasOwn(SCREENS, screen) ? SCREENS[screen]! : null;
}
