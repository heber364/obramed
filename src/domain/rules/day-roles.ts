import type { JobTitleCount } from '../entities';

// "1 mestre de obras, 2 pedreiros, 1 servente e 1 ajudante" (#73, D2-dono-dia).
// The project owner sees only job title and count, never the name. People who
// came without being registered show up as helpers.

/** Plural of the first word: "mestre de obras" → "mestres de obras". */
export function pluralOfJobTitle(jobTitle: string): string {
  const [first = '', ...rest] = jobTitle.split(' ');
  let plural: string;
  if (/[aeiouáéíóúâêôãõ]$/i.test(first)) plural = `${first}s`;
  else if (/[rz]$/i.test(first)) plural = `${first}es`;
  else if (/al$|el$|ol$|ul$/i.test(first)) plural = `${first.slice(0, -1)}is`;
  else if (/m$/i.test(first)) plural = `${first.slice(0, -1)}ns`;
  else plural = first;
  return [plural, ...rest].join(' ');
}

function part(count: number, jobTitle: string): string {
  const text = jobTitle.trim().toLocaleLowerCase('pt-BR');
  return `${count} ${count === 1 ? text : pluralOfJobTitle(text)}`;
}

function join(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}`;
}

/**
 * Line of the day's job titles. `crewSize` is the day's total; whatever exceeds
 * the marked job titles are unregistered helpers. Empty when nobody was
 * marked: then the screen shows only the total, as before.
 */
export function jobTitlesText(jobTitles: readonly JobTitleCount[], crewSize: number): string {
  if (jobTitles.length === 0) return '';
  const marked = jobTitles.reduce((sum, f) => sum + f.count, 0);
  const parts = jobTitles.map((f) => part(f.count, f.jobTitle));
  const unregistered = crewSize - marked;
  if (unregistered > 0) parts.push(part(unregistered, 'ajudante'));
  return join(parts);
}
