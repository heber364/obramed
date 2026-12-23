import { describe, expect, it } from 'vitest';
import { numeroLongo, saldo, subtituloDaObra, totalGasto } from '@/app/(app)/obras/summary';

describe('subtítulo da obra', () => {
  it('conta o dia do início como dia 1', () => {
    expect(subtituloDaObra('2026-09-02', '2026-09-02')).toBe('Dia 1 · começou hoje');
    expect(subtituloDaObra('2026-09-02', '2026-09-04')).toBe('Dia 3 · começou em 02/09/2026');
  });

  it('obra que ainda vai começar', () => {
    expect(subtituloDaObra('2026-09-10', '2026-09-02')).toBe('Começa em 10/09/2026');
  });

  it('obra antiga sem início não mostra subtítulo', () => {
    expect(subtituloDaObra(null, '2026-09-02')).toBeNull();
  });
});

describe('total gasto', () => {
  it('nada lançado, com e sem previsto', () => {
    expect(totalGasto(0, 25_000_000)).toEqual({
      numero: '0,00',
      legenda: 'Nenhuma despesa ainda · previsto R$ 250.000,00',
      acimaDoPrevisto: false,
    });
    expect(totalGasto(0, null).legenda).toBe('Nenhuma despesa ainda');
  });

  it('mostra a parte do previsto já gasta, arredondada', () => {
    expect(totalGasto(8_357_000, 25_000_000)).toEqual({
      numero: '83.570,00',
      legenda: '33% dos R$ 250.000,00 previstos',
      acimaDoPrevisto: false,
    });
  });

  it('marca quando passa do previsto', () => {
    expect(totalGasto(26_000_000, 25_000_000)).toMatchObject({
      legenda: '104% dos R$ 250.000,00 previstos',
      acimaDoPrevisto: true,
    });
  });

  it('sem previsto', () => {
    expect(totalGasto(1_000, null).legenda).toBe('Sem valor previsto');
  });
});

describe('saldo', () => {
  it('nada lançado', () => {
    expect(saldo(0, 0)).toEqual({
      numero: '0,00',
      negativo: false,
      rotuloAcessivel: 'R$ 0,00',
      legenda: 'Lance a primeira receita ou despesa para o saldo aparecer.',
    });
  });

  it('positivo mostra quanto entrou e saiu', () => {
    expect(saldo(9_600_000, 8_357_000)).toMatchObject({
      numero: '12.430,00',
      negativo: false,
      legenda: 'Entrou R$ 96.000,00 · saiu R$ 83.570,00',
    });
  });

  it('negativo leva a palavra "menos" para o leitor de tela', () => {
    expect(saldo(1_000_000, 1_325_000)).toEqual({
      numero: '3.250,00',
      negativo: true,
      rotuloAcessivel: 'menos R$ 3.250,00',
      legenda: 'Saiu mais do que entrou. Faltam receitas lançadas?',
    });
  });
});

describe('número longo', () => {
  it('acima de 10 caracteres usa a fonte menor', () => {
    expect(numeroLongo('250.000,00')).toBe(false);
    expect(numeroLongo('1.234.567,89')).toBe(true);
  });
});
