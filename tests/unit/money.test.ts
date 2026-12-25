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
  ])('lê "%s" como %i centavos', (texto, centavos) => {
    expect(reaisToCents(texto)).toBe(centavos);
  });

  it.each(['', 'abc', '12,345', '1.23', '12.3456,00', '-10', '1,2,3', '99999999999999999999'])(
    'recusa "%s"',
    (texto) => {
      expect(reaisToCents(texto)).toBeUndefined();
    },
  );
});

describe('formatReais', () => {
  it('formata no jeito brasileiro, sem o R$', () => {
    expect(formatReais(25_000_000)).toBe('250.000,00');
    expect(formatReais(5)).toBe('0,05');
  });

  it('mostra o valor sem sinal: a tela põe o sinal à parte', () => {
    expect(formatReais(-1_500)).toBe('15,00');
  });
});
