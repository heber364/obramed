import { describe, expect, it } from 'vitest';
import { pluralOfJobTitle, jobTitlesText } from '@/domain/rules/day-roles';

describe('funções do dia no link do dono (#73)', () => {
  it.each([
    ['pedreiro', 'pedreiros'],
    ['servente', 'serventes'],
    ['mestre de obras', 'mestres de obras'],
    ['armador', 'armadores'],
    ['pintor', 'pintores'],
    ['oficial', 'oficiais'],
    ['vigia', 'vigias'],
  ])('%s vira %s', (funcao, plural) => {
    expect(pluralOfJobTitle(funcao)).toBe(plural);
  });

  it('junta com vírgula e "e", e põe os sem cadastro como ajudante', () => {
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

  it('sem ninguém marcado, fica vazio e a tela mostra só o total', () => {
    expect(jobTitlesText([], 6)).toBe('');
  });
});
