import { team as T } from '@/i18n/pt-BR/team';
import { isValidDate } from '@/lib/dates';

// Functions of the crew screens (#73); the text is in src/i18n/pt-BR/team.ts. No person name in an address or URL
// notice: the notice after saving is generic.

/** "ZC" for "Zé Carlos"; "A" for "Ana". Letters only. */
export function initials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .map((p) => [...p].find((c) => /\p{L}/u.test(c)))
    .filter((c): c is string => c !== undefined);
  const chosen = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts.slice(0, 1);
  return chosen.join('').toLocaleUpperCase('pt-BR');
}

/**
 * Where the person came from to the crew: "hoje" is today's form, a date
 * is the "Editar o dia" of that date. Anything else goes back to the diary.
 */
export type Origin = 'hoje' | string | undefined;

export function readOrigin(from: unknown): Origin {
  if (from === 'hoje') return 'hoje';
  return typeof from === 'string' && isValidDate(from) ? from : undefined;
}

export function backFromCrew(projectId: string, from: Origin): string {
  if (from === 'hoje') return `/obras/${projectId}/diario/hoje`;
  if (from) return `/obras/${projectId}/diario/${from}/editar`;
  return `/obras/${projectId}/diario`;
}

/** Address inside the crew, keeping the origin for the list's Back. */
export function inCrew(projectId: string, path: string, from: Origin, notice?: string): string {
  const search = new URLSearchParams();
  if (from) search.set('de', from);
  if (notice) search.set(notice, '1');
  const q = search.toString();
  return `/obras/${projectId}/equipe${path}${q ? `?${q}` : ''}`;
}

export type CrewNotice = keyof typeof T.notices;

export function crewNotice(search: Record<string, unknown>): string | undefined {
  for (const key of Object.keys(T.notices) as CrewNotice[]) if (search[key] === '1') return T.notices[key];
  return undefined;
}
