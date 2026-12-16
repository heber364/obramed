import { describe, expect, it } from 'vitest';
import { aplicarTecla, ehTecla, type Tecla } from '@/app/(app)/obras/[id]/lancar/teclado';

const digitar = (teclas: Tecla[], inicio = 0) => teclas.reduce(aplicarTecla, inicio);

describe('teclado do valor', () => {
  it('entra pelos centavos', () => {
    expect(digitar(['1', '4', '8', '0', '0', '0'])).toBe(1_480_00);
    expect(digitar(['5'])).toBe(5);
    expect(digitar(['1', '00'])).toBe(100);
  });

  it('zero à esquerda não conta', () => {
    expect(digitar(['0', '0', '00', '7'])).toBe(7);
  });

  it('apagar tira o último número', () => {
    expect(digitar(['1', '4', '8', 'apagar'])).toBe(14);
    expect(digitar(['apagar'])).toBe(0);
  });

  it('para no teto de R$ 9.999.999,99', () => {
    const noTeto = digitar(['9', '9', '9', '9', '9', '9', '9', '9', '9']);
    expect(noTeto).toBe(999_999_999);
    expect(aplicarTecla(noTeto, '1')).toBe(noTeto);
    expect(aplicarTecla(noTeto, '00')).toBe(noTeto);
    expect(aplicarTecla(12_345_678, '00')).toBe(12_345_678);
  });

  it('reconhece só as teclas que existem', () => {
    expect(ehTecla('7')).toBe(true);
    expect(ehTecla('00')).toBe(true);
    expect(ehTecla('apagar')).toBe(true);
    expect(ehTecla('000')).toBe(false);
    expect(ehTecla('a')).toBe(false);
    expect(ehTecla('')).toBe(false);
  });
});
