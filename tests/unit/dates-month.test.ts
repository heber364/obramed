import { describe, expect, it } from 'vitest';
import {
  deslocarMes,
  ehMesValido,
  limitesDoMes,
  mesDe,
  nomeDoMes,
  nomeDoMesMinusculo,
  rotuloDoDia,
} from '@/lib/dates';

describe('meses e dias da lista de lançamentos', () => {
  it('reconhece só meses AAAA-MM que existem', () => {
    expect(ehMesValido('2026-12')).toBe(true);
    expect(ehMesValido('2026-13')).toBe(false);
    expect(ehMesValido('2026-00')).toBe(false);
    expect(ehMesValido('2026-1')).toBe(false);
    expect(ehMesValido('dezembro')).toBe(false);
  });

  it('acha o mês de uma data e os limites do mês', () => {
    expect(mesDe('2026-12-16')).toBe('2026-12');
    expect(limitesDoMes('2026-12')).toEqual({ de: '2026-12-01', ate: '2026-12-31' });
    expect(limitesDoMes('2026-02')).toEqual({ de: '2026-02-01', ate: '2026-02-28' });
    expect(limitesDoMes('2028-02')).toEqual({ de: '2028-02-01', ate: '2028-02-29' });
  });

  it('anda meses para frente e para trás, virando o ano', () => {
    expect(deslocarMes('2026-12', 1)).toBe('2027-01');
    expect(deslocarMes('2026-01', -1)).toBe('2025-12');
    expect(deslocarMes('2026-06', 0)).toBe('2026-06');
  });

  it('dá nome ao mês', () => {
    expect(nomeDoMes('2026-12')).toBe('Dezembro 2026');
    expect(nomeDoMes('2026-03')).toBe('Março 2026');
    expect(nomeDoMesMinusculo('2026-12')).toBe('dezembro');
  });

  it('agrupa por Hoje, Ontem e dia da semana', () => {
    const hoje = '2026-12-16';
    expect(rotuloDoDia('2026-12-16', hoje)).toBe('Hoje · 16/12');
    expect(rotuloDoDia('2026-12-15', hoje)).toBe('Ontem · 15/12');
    // 12/12/2026 é sábado; 11/12/2026, sexta.
    expect(rotuloDoDia('2026-12-12', hoje)).toBe('Sáb · 12/12');
    expect(rotuloDoDia('2026-12-11', hoje)).toBe('Sex · 11/12');
    expect(rotuloDoDia('2027-01-01', '2026-12-31')).toBe('Sex · 01/01');
  });
});
