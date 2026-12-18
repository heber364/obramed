import { describe, expect, it } from 'vitest';
import { pluralDaFuncao, textoDasFuncoes } from '@/dominio/regras/funcoes-do-dia';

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
    expect(pluralDaFuncao(funcao)).toBe(plural);
  });

  it('junta com vírgula e "e", e põe os sem cadastro como ajudante', () => {
    expect(
      textoDasFuncoes(
        [
          { funcao: 'Pedreiro', quantidade: 2 },
          { funcao: 'Mestre de obras', quantidade: 1 },
          { funcao: 'Servente', quantidade: 1 },
        ],
        5,
      ),
    ).toBe('2 pedreiros, 1 mestre de obras, 1 servente e 1 ajudante');
    expect(textoDasFuncoes([{ funcao: 'Pedreiro', quantidade: 1 }], 1)).toBe('1 pedreiro');
    expect(textoDasFuncoes([{ funcao: 'Servente', quantidade: 2 }], 4)).toBe('2 serventes e 2 ajudantes');
  });

  it('sem ninguém marcado, fica vazio e a tela mostra só o total', () => {
    expect(textoDasFuncoes([], 6)).toBe('');
  });
});
