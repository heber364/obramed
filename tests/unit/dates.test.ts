import { describe, expect, it } from 'vitest';
import { projectDay, isValidDate, formatDate, todayInSaoPaulo } from '@/lib/dates';

describe('datas', () => {
  it('hoje é o dia de São Paulo, não o de UTC', () => {
    // 02h de 3/9 em UTC ainda é 23h de 2/9 em São Paulo.
    expect(todayInSaoPaulo(new Date('2026-09-03T02:00:00Z'))).toBe('2026-09-02');
    expect(todayInSaoPaulo(new Date('2026-09-03T12:00:00Z'))).toBe('2026-09-03');
  });

  it('aceita só datas que existem', () => {
    expect(isValidDate('2026-09-02')).toBe(true);
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('02/09/2026')).toBe(false);
    expect(isValidDate('')).toBe(false);
  });

  it('formata como dd/mm/aaaa', () => {
    expect(formatDate('2026-09-02')).toBe('02/09/2026');
  });

  it('conta o dia do início como dia 1', () => {
    expect(projectDay('2026-09-02', '2026-09-02')).toBe(1);
    expect(projectDay('2026-09-02', '2026-09-03')).toBe(2);
    expect(projectDay('2026-08-01', '2026-09-01')).toBe(32);
  });

  it('nunca mostra dia zero ou negativo para início no futuro', () => {
    expect(projectDay('2026-09-10', '2026-09-02')).toBe(1);
  });
});
