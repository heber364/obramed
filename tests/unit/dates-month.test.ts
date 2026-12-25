import { describe, expect, it } from 'vitest';
import {
  shiftMonth,
  isValidMonth,
  monthBounds,
  monthOf,
  monthName,
  lowercaseMonthName,
  dayGroupLabel,
} from '@/lib/dates';

describe('months and days of the entries list', () => {
  it('recognizes only YYYY-MM months that exist', () => {
    expect(isValidMonth('2026-12')).toBe(true);
    expect(isValidMonth('2026-13')).toBe(false);
    expect(isValidMonth('2026-00')).toBe(false);
    expect(isValidMonth('2026-1')).toBe(false);
    expect(isValidMonth('dezembro')).toBe(false);
  });

  it('finds the month of a date and the month limits', () => {
    expect(monthOf('2026-12-16')).toBe('2026-12');
    expect(monthBounds('2026-12')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthBounds('2026-02')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('moves months forward and back, crossing the year', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-06', 0)).toBe('2026-06');
  });

  it('names the month', () => {
    expect(monthName('2026-12')).toBe('Dezembro 2026');
    expect(monthName('2026-03')).toBe('Março 2026');
    expect(lowercaseMonthName('2026-12')).toBe('dezembro');
  });

  it('groups by Today, Yesterday and weekday', () => {
    const todayValue = '2026-12-16';
    expect(dayGroupLabel('2026-12-16', todayValue)).toBe('Hoje · 16/12');
    expect(dayGroupLabel('2026-12-15', todayValue)).toBe('Ontem · 15/12');
    // 12/12/2026 é sábado; 11/12/2026, sexta.
    expect(dayGroupLabel('2026-12-12', todayValue)).toBe('Sáb · 12/12');
    expect(dayGroupLabel('2026-12-11', todayValue)).toBe('Sex · 11/12');
    expect(dayGroupLabel('2027-01-01', '2026-12-31')).toBe('Sex · 01/01');
  });
});
