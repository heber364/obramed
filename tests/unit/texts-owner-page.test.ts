import { describe, expect, it } from 'vitest';
import { diaAntesValido } from '@/app/d/[token]/read';
import {
  fotosDoCard,
  linhaDaEmpresa,
  rotuloDoDiaPublico,
  textoDaAtualizacao,
  textoDaFoto,
} from '@/app/d/[token]/format';

const agora = new Date('2026-12-16T20:40:00Z'); // 17h40 em São Paulo

describe('textos da página do dono', () => {
  it('atualização de hoje e de outro dia, na hora de São Paulo', () => {
    expect(textoDaAtualizacao(new Date('2026-12-16T20:40:00Z'), agora)).toBe(
      'Atualizado hoje, 16/12, às 17h40',
    );
    expect(textoDaAtualizacao(new Date('2026-12-15T12:00:00Z'), agora)).toBe('Atualizado em 15/12, às 09h00');
    // 01h00 UTC do dia 17 ainda é dia 16 em São Paulo.
    expect(textoDaAtualizacao(new Date('2026-12-17T01:00:00Z'), agora)).toBe(
      'Atualizado hoje, 16/12, às 22h00',
    );
  });

  it('rótulo do dia e texto alternativo da foto', () => {
    expect(rotuloDoDiaPublico('2026-12-16', '2026-12-16')).toBe('Hoje · Quarta, 16/12');
    expect(rotuloDoDiaPublico('2026-12-14', '2026-12-16')).toBe('Segunda, 14/12');
    expect(textoDaFoto('2026-12-16', 1, 1)).toBe('Foto de quarta, 16/12');
    expect(textoDaFoto('2026-12-16', 2, 5)).toBe('Foto de quarta, 16/12, 2 de 5');
  });

  it('até 4 fotos aparecem todas; com mais, 3 e o bloco +N', () => {
    expect(fotosDoCard(0)).toEqual({ mostrar: 0, resto: 0 });
    expect(fotosDoCard(4)).toEqual({ mostrar: 4, resto: 0 });
    expect(fotosDoCard(7)).toEqual({ mostrar: 3, resto: 4 });
  });

  it('linha da empresa com e sem início', () => {
    expect(linhaDaEmpresa('Lima Construções', '2026-09-02')).toBe(
      'Obra de Lima Construções · começou em 02/09/2026',
    );
    expect(linhaDaEmpresa('Lima Construções', null)).toBe('Obra de Lima Construções');
  });

  it('dia de paginação só passa quando é data válida', () => {
    expect(diaAntesValido('2026-12-01')).toBe('2026-12-01');
    expect(diaAntesValido('2026-02-30')).toBeUndefined();
    expect(diaAntesValido(['2026-12-01'])).toBeUndefined();
    expect(diaAntesValido("2026-12-01' or 1=1")).toBeUndefined();
  });
});
