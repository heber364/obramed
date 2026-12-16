import { describe, expect, it } from 'vitest';
import {
  avisoDeAtualizada,
  avisoDeMudouAntes,
  efeitoNaObra,
  rotuloDaEtapa,
} from '@/app/(app)/obras/[id]/avanco/textos';
import type { MudancaDeAndamento } from '@/dominio/entidades';
import { percentualNoInicioDoDia, variacaoDoDia } from '@/dominio/regras/etapas';
import { diaEHora, inicioDoDiaEmSaoPaulo } from '@/lib/datas';

describe('textos do avanço', () => {
  it('nome da linha para leitor de tela', () => {
    expect(rotuloDaEtapa('Revestimentos', 50, 12)).toBe('Revestimentos, 50% feito, peso 12% da obra');
    expect(rotuloDaEtapa('Fundação', 100, 10)).toBe('Fundação, pronta, peso 10% da obra');
  });

  it('aviso depois de salvar e efeito antes de salvar', () => {
    expect(avisoDeAtualizada('Revestimentos', 60, 63)).toBe('Revestimentos em 60%. A obra está em 63%.');
    expect(efeitoNaObra(62, 63)).toBe('A obra vai de 62% para 63%.');
    expect(efeitoNaObra(62, 62)).toBe('A obra continua em 62%.');
    expect(efeitoNaObra(null, null)).toBeNull();
  });

  it('aviso de quem mudou antes usa o primeiro nome', () => {
    expect(avisoDeMudouAntes('Revestimentos', 60, 'Paulo Lima')).toBe(
      'Paulo mudou Revestimentos para 60% agora há pouco. Confira antes de salvar.',
    );
    expect(avisoDeMudouAntes('Pisos', 30, null)).toBe(
      'Outra pessoa mudou Pisos para 30% agora há pouco. Confira antes de salvar.',
    );
  });
});

describe('avanço do dia', () => {
  const mudanca = (etapaId: string, de: number, para: number, criadoEm: string): MudancaDeAndamento => ({
    id: `${etapaId}-${criadoEm}`,
    etapaId,
    de,
    para,
    criadoPor: null,
    criadoPorNome: null,
    criadoEm: new Date(criadoEm),
  });

  it('o dia começa à meia-noite de São Paulo e a hora aparece no fuso de lá', () => {
    expect(inicioDoDiaEmSaoPaulo(new Date('2026-12-16T02:30:00Z')).toISOString()).toBe(
      '2026-12-15T03:00:00.000Z',
    );
    expect(inicioDoDiaEmSaoPaulo(new Date('2026-12-16T20:40:00Z')).toISOString()).toBe(
      '2026-12-16T03:00:00.000Z',
    );
    expect(diaEHora(new Date('2026-12-16T20:40:00Z'))).toBe('16/12, 17h40');
  });

  it('volta cada etapa mudada hoje para o valor de antes da primeira mudança do dia', () => {
    const inicio = new Date('2026-12-16T03:00:00Z');
    const etapas = [
      { id: 'a', peso: 50, percentualConcluido: 80 },
      { id: 'b', peso: 50, percentualConcluido: 40 },
    ];
    const historicos = new Map([
      [
        'a',
        [
          mudanca('a', 60, 80, '2026-12-16T18:00:00Z'),
          mudanca('a', 50, 60, '2026-12-16T12:00:00Z'),
          mudanca('a', 0, 50, '2026-12-15T12:00:00Z'),
        ],
      ],
      ['b', [mudanca('b', 0, 40, '2026-12-14T12:00:00Z')]],
    ]);
    // Começo do dia: a em 50, b em 40 → 45%. Agora: 80 e 40 → 60%.
    expect(percentualNoInicioDoDia(etapas, historicos, inicio)).toBe(45);
    expect(variacaoDoDia(45, 60)).toBe('Subiu de 45% hoje');
    expect(variacaoDoDia(60, 45)).toBe('Desceu de 60% hoje');
    expect(variacaoDoDia(60, 60)).toBeNull();
    expect(variacaoDoDia(null, 60)).toBeNull();
  });
});
