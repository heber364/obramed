import { describe, expect, it } from 'vitest';
import { pluralOfJobTitle, jobTitlesText } from '@/domain/rules/day-roles';

describe('roles of the day on the owner link (issue 73)', () => {
  it.each([
    ['pedreiro', 'pedreiros'],
    ['servente', 'serventes'],
    ['mestre de obras', 'mestres de obras'],
    ['armador', 'armadores'],
    ['pintor', 'pintores'],
    ['oficial', 'oficiais'],
    ['vigia', 'vigias'],
  ])('%s vira %s', (role, plural) => {
    expect(pluralOfJobTitle(role)).toBe(plural);
  });

  it('joins with a comma and "e", and puts the unregistered as helper', () => {
    expect(
      jobTitlesText(
        [
          { jobTitle: 'Pedreiro', count: 2 },
          { jobTitle: 'Mestre de obras', count: 1 },
          { jobTitle: 'Servente', count: 1 },
        ],
        5,
      ),
    ).toBe('2 pedreiros, 1 mestre de obras, 1 servente e 1 ajudante');
    expect(jobTitlesText([{ jobTitle: 'Pedreiro', count: 1 }], 1)).toBe('1 pedreiro');
    expect(jobTitlesText([{ jobTitle: 'Servente', count: 2 }], 4)).toBe('2 serventes e 2 ajudantes');
  });

  it('with nobody marked, it stays empty and the screen shows only the total', () => {
    expect(jobTitlesText([], 6)).toBe('');
  });
});
