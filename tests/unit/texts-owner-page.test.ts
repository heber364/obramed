import { describe, expect, it } from 'vitest';
import { dayBeforeValid } from '@/app/d/[token]/read';
import { cardPhotos, companyRow, publicDayLabel, updateText, photoText } from '@/app/d/[token]/format';

const now = new Date('2026-12-16T20:40:00Z'); // 17h40 in São Paulo

describe('owner page texts', () => {
  it('update of today and of another day, in São Paulo time', () => {
    expect(updateText(new Date('2026-12-16T20:40:00Z'), now)).toBe('Atualizado hoje, 16/12, às 17h40');
    expect(updateText(new Date('2026-12-15T12:00:00Z'), now)).toBe('Atualizado em 15/12, às 09h00');
    // 01h00 UTC on day 17 is still day 16 in São Paulo.
    expect(updateText(new Date('2026-12-17T01:00:00Z'), now)).toBe('Atualizado hoje, 16/12, às 22h00');
  });

  it('day label and alternative text of the photo', () => {
    expect(publicDayLabel('2026-12-16', '2026-12-16')).toBe('Hoje · Quarta, 16/12');
    expect(publicDayLabel('2026-12-14', '2026-12-16')).toBe('Segunda, 14/12');
    expect(photoText('2026-12-16', 1, 1)).toBe('Foto de quarta, 16/12');
    expect(photoText('2026-12-16', 2, 5)).toBe('Foto de quarta, 16/12, 2 de 5');
  });

  it('up to 4 photos all appear; with more, 3 and the +N block', () => {
    expect(cardPhotos(0)).toEqual({ show: 0, rest: 0 });
    expect(cardPhotos(4)).toEqual({ show: 4, rest: 0 });
    expect(cardPhotos(7)).toEqual({ show: 3, rest: 4 });
  });

  it('company line with and without a start', () => {
    expect(companyRow('Lima Construções', '2026-09-02')).toBe(
      'Obra de Lima Construções · começou em 02/09/2026',
    );
    expect(companyRow('Lima Construções', null)).toBe('Obra de Lima Construções');
  });

  it('a pagination day only passes when it is a valid date', () => {
    expect(dayBeforeValid('2026-12-01')).toBe('2026-12-01');
    expect(dayBeforeValid('2026-02-30')).toBeUndefined();
    expect(dayBeforeValid(['2026-12-01'])).toBeUndefined();
    expect(dayBeforeValid("2026-12-01' or 1=1")).toBeUndefined();
  });
});
