import { describe, expect, it } from 'vitest';
import { projectDay, isValidDate, formatDate, todayInSaoPaulo } from '@/lib/dates';

describe('dates', () => {
  it('today is the São Paulo day, not the UTC one', () => {
    // 02h of 3/9 in UTC is still 23h of 2/9 in São Paulo.
    expect(todayInSaoPaulo(new Date('2026-09-03T02:00:00Z'))).toBe('2026-09-02');
    expect(todayInSaoPaulo(new Date('2026-09-03T12:00:00Z'))).toBe('2026-09-03');
  });

  it('accepts only dates that exist', () => {
    expect(isValidDate('2026-09-02')).toBe(true);
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-13-01')).toBe(false);
    expect(isValidDate('02/09/2026')).toBe(false);
    expect(isValidDate('')).toBe(false);
  });

  it('formats as dd/mm/yyyy', () => {
    expect(formatDate('2026-09-02')).toBe('02/09/2026');
  });

  it('counts the start day as day 1', () => {
    expect(projectDay('2026-09-02', '2026-09-02')).toBe(1);
    expect(projectDay('2026-09-02', '2026-09-03')).toBe(2);
    expect(projectDay('2026-08-01', '2026-09-01')).toBe(32);
  });

  it('never shows day zero or negative for a future start', () => {
    expect(projectDay('2026-09-10', '2026-09-02')).toBe(1);
  });
});
