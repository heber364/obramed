import { describe, expect, it } from 'vitest';
import { diaEMes, horaEmSaoPaulo, rotuloCurtoDoDia, rotuloLongoDoDia } from '@/lib/datas';

describe('datas do diário', () => {
  it('dia e mês', () => {
    expect(diaEMes('2026-12-05')).toBe('05/12');
  });

  it('rótulo curto da linha do tempo', () => {
    expect(rotuloCurtoDoDia('2026-12-15')).toBe('Ter · 15/12');
    expect(rotuloCurtoDoDia('2026-12-13')).toBe('Dom · 13/12');
  });

  it('rótulo longo do botão de data', () => {
    expect(rotuloLongoDoDia('2026-12-16', '2026-12-16')).toBe('Hoje · Quarta, 16/12');
    expect(rotuloLongoDoDia('2026-12-15', '2026-12-16')).toBe('Ontem · Terça, 15/12');
    expect(rotuloLongoDoDia('2026-12-12', '2026-12-16')).toBe('Sábado, 12/12');
    // Virada de ano.
    expect(rotuloLongoDoDia('2026-12-31', '2027-01-01')).toBe('Ontem · Quinta, 31/12');
  });

  it('hora no fuso de São Paulo, de qualquer fuso do servidor', () => {
    expect(horaEmSaoPaulo(new Date('2026-12-16T20:40:00Z'))).toBe('17h40');
    expect(horaEmSaoPaulo(new Date('2026-12-17T02:05:00Z'))).toBe('23h05');
    expect(horaEmSaoPaulo(new Date('2026-12-16T03:00:00Z'))).toBe('00h00');
  });
});
