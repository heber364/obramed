import { describe, expect, it } from 'vitest';
import { diaDaObra, ehDataValida, formatarData, hojeEmSaoPaulo } from '@/lib/dates';

describe('datas', () => {
  it('hoje é o dia de São Paulo, não o de UTC', () => {
    // 02h de 3/9 em UTC ainda é 23h de 2/9 em São Paulo.
    expect(hojeEmSaoPaulo(new Date('2026-09-03T02:00:00Z'))).toBe('2026-09-02');
    expect(hojeEmSaoPaulo(new Date('2026-09-03T12:00:00Z'))).toBe('2026-09-03');
  });

  it('aceita só datas que existem', () => {
    expect(ehDataValida('2026-09-02')).toBe(true);
    expect(ehDataValida('2028-02-29')).toBe(true);
    expect(ehDataValida('2026-02-29')).toBe(false);
    expect(ehDataValida('2026-13-01')).toBe(false);
    expect(ehDataValida('02/09/2026')).toBe(false);
    expect(ehDataValida('')).toBe(false);
  });

  it('formata como dd/mm/aaaa', () => {
    expect(formatarData('2026-09-02')).toBe('02/09/2026');
  });

  it('conta o dia do início como dia 1', () => {
    expect(diaDaObra('2026-09-02', '2026-09-02')).toBe(1);
    expect(diaDaObra('2026-09-02', '2026-09-03')).toBe(2);
    expect(diaDaObra('2026-08-01', '2026-09-01')).toBe(32);
  });

  it('nunca mostra dia zero ou negativo para início no futuro', () => {
    expect(diaDaObra('2026-09-10', '2026-09-02')).toBe(1);
  });
});
