import { describe, expect, it } from 'vitest';
import { longNumber, balance, projectSubtitle, totalSpent } from '@/app/(app)/obras/summary';

describe('project subtitle', () => {
  it('counts the start day as day 1', () => {
    expect(projectSubtitle('2026-09-02', '2026-09-02')).toBe('Dia 1 · começou hoje');
    expect(projectSubtitle('2026-09-02', '2026-09-04')).toBe('Dia 3 · começou em 02/09/2026');
  });

  it('a project that is yet to start', () => {
    expect(projectSubtitle('2026-09-10', '2026-09-02')).toBe('Começa em 10/09/2026');
  });

  it('an old project with no start shows no subtitle', () => {
    expect(projectSubtitle(null, '2026-09-02')).toBeNull();
  });
});

describe('total spent', () => {
  it('nothing recorded, with and without expected', () => {
    expect(totalSpent(0, 25_000_000)).toEqual({
      number: '0,00',
      caption: 'Nenhuma despesa ainda · previsto R$ 250.000,00',
      aboveExpected: false,
    });
    expect(totalSpent(0, null).caption).toBe('Nenhuma despesa ainda');
  });

  it('shows the part of the expected already spent, rounded', () => {
    expect(totalSpent(8_357_000, 25_000_000)).toEqual({
      number: '83.570,00',
      caption: '33% dos R$ 250.000,00 previstos',
      aboveExpected: false,
    });
  });

  it('marks when it goes over the expected', () => {
    expect(totalSpent(26_000_000, 25_000_000)).toMatchObject({
      caption: '104% dos R$ 250.000,00 previstos',
      aboveExpected: true,
    });
  });

  it('without expected', () => {
    expect(totalSpent(1_000, null).caption).toBe('Sem valor previsto');
  });
});

describe('balance', () => {
  it('nothing recorded', () => {
    expect(balance(0, 0)).toEqual({
      number: '0,00',
      negative: false,
      labelAccessible: 'R$ 0,00',
      caption: 'Lance a primeira receita ou despesa para o saldo aparecer.',
    });
  });

  it('positive shows how much came in and went out', () => {
    expect(balance(9_600_000, 8_357_000)).toMatchObject({
      number: '12.430,00',
      negative: false,
      caption: 'Entrou R$ 96.000,00 · saiu R$ 83.570,00',
    });
  });

  it('negative carries the word "menos" for the screen reader', () => {
    expect(balance(1_000_000, 1_325_000)).toEqual({
      number: '3.250,00',
      negative: true,
      labelAccessible: 'menos R$ 3.250,00',
      caption: 'Saiu mais do que entrou. Faltam receitas lançadas?',
    });
  });
});

describe('long number', () => {
  it('above 10 characters uses the smaller font', () => {
    expect(longNumber('250.000,00')).toBe(false);
    expect(longNumber('1.234.567,89')).toBe(true);
  });
});
