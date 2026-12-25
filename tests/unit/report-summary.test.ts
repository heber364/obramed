// Card "Despesas de [mês]" da tela do relatório (issue 105).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PeriodSummary } from '@/app/(app)/obras/[id]/relatorio/period-summary';
import {
  summaryEntries,
  stageRowName,
  summaryPercent,
  pdfText,
} from '@/app/(app)/obras/[id]/relatorio/summary-format';

describe('textos do resumo do relatório', () => {
  it('percentual, lançamentos e etapa arquivada', () => {
    expect(summaryPercent(284)).toBe('28,4%');
    expect(summaryPercent(0)).toBe('0,0%');
    expect(summaryEntries(1)).toBe('1 lançamento');
    expect(summaryEntries(0)).toBe('0 lançamentos');
    expect(stageRowName({ name: 'Reboco', archived: true })).toBe('Reboco (arquivada)');
    expect(stageRowName({ name: 'Sem etapa', archived: false })).toBe('Sem etapa');
  });

  it('o texto do PDF muda com o plano', () => {
    expect(pdfText(true)).toBe(
      'O PDF traz os totais por categoria e por etapa e a lista de lançamentos do período. Não traz as fotos dos comprovantes.',
    );
    expect(pdfText(false)).toBe(
      'O PDF traz os totais por categoria e a lista de lançamentos do período. Não traz as fotos dos comprovantes.',
    );
  });
});

describe('card do resumo', () => {
  const plano = { pro: false, trialUsed: false, canSubscribe: true };

  it('começa carregando, com as abas; no Grátis a aba Por etapa tem o selo PRO', () => {
    const html = renderToStaticMarkup(
      createElement(PeriodSummary, {
        projectId: 'o1',
        search: 'periodo=mes',
        title: 'Despesas de dezembro',
        plan: plano,
      }),
    );
    expect(html).toContain('Despesas de dezembro');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Por categoria');
    expect(html).toMatch(/Por etapa<span class="selo-pro"/);
    expect(html).toContain('aria-busy="true"');
  });

  it('no Pro, a aba Por etapa não tem selo', () => {
    const html = renderToStaticMarkup(
      createElement(PeriodSummary, {
        projectId: 'o1',
        search: 'periodo=mes',
        title: 'Despesas de dezembro',
        plan: { ...plano, pro: true },
      }),
    );
    expect(html).not.toContain('selo-pro');
  });

  it('sem as duas datas, não mostra nada', () => {
    expect(
      renderToStaticMarkup(
        createElement(PeriodSummary, { projectId: 'o1', search: null, title: 'x', plan: plano }),
      ),
    ).toBe('');
  });
});
