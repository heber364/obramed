import { describe, expect, it } from 'vitest';
import { formatReais, reaisToCents } from '@/lib/money';

describe('reaisToCents', () => {
  it.each([
    ['250.000,00', 25_000_000],
    ['250000', 25_000_000],
    ['1.234,5', 123_450],
    ['R$ 80,00', 8_000],
    ['0,99', 99],
    [' 12 ', 1_200],
  ])('lê "%s" como %i centavos', (text, cents) => {
    expect(reaisToCents(text)).toBe(cents);
  });

  it.each(['', 'abc', '12,345', '1.23', '12.3456,00', '-10', '1,2,3', '99999999999999999999'])(
    'recusa "%s"',
    (text) => {
      expect(reaisToCents(text)).toBeUndefined();
    },
  );
});

describe('formatReais', () => {
  it('formats the Brazilian way, without the R$', () => {
    expect(formatReais(25_000_000)).toBe('250.000,00');
    expect(formatReais(5)).toBe('0,05');
  });

  it('shows the amount without a sign: the screen puts the sign separately', () => {
    expect(formatReais(-1_500)).toBe('15,00');
  });
});
