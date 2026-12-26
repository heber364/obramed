// "Expenses of [month]" card on the report screen (issue 105).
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

describe('report summary texts', () => {
  it('percentage, entries and archived stage', () => {
    expect(summaryPercent(284)).toBe('28,4%');
    expect(summaryPercent(0)).toBe('0,0%');
    expect(summaryEntries(1)).toBe('1 lançamento');
    expect(summaryEntries(0)).toBe('0 lançamentos');
    expect(stageRowName({ name: 'Reboco', archived: true })).toBe('Reboco (arquivada)');
    expect(stageRowName({ name: 'Sem etapa', archived: false })).toBe('Sem etapa');
  });

  it('the PDF text changes with the plan', () => {
    expect(pdfText(true)).toBe(
      'O PDF traz os totais por categoria e por etapa e a lista de lançamentos do período. Não traz as fotos dos comprovantes.',
    );
    expect(pdfText(false)).toBe(
      'O PDF traz os totais por categoria e a lista de lançamentos do período. Não traz as fotos dos comprovantes.',
    );
  });
});

describe('summary card', () => {
  const plan = { pro: false, trialUsed: false, canSubscribe: true };

  it('starts loading, with the tabs; on Free the By stage tab has the PRO badge', () => {
    const html = renderToStaticMarkup(
      createElement(PeriodSummary, {
        projectId: 'o1',
        search: 'periodo=mes',
        title: 'Despesas de dezembro',
        plan: plan,
      }),
    );
    expect(html).toContain('Despesas de dezembro');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Por categoria');
    expect(html).toMatch(/Por etapa<span class="selo-pro"/);
    expect(html).toContain('aria-busy="true"');
  });

  it('on Pro, the By stage tab has no badge', () => {
    const html = renderToStaticMarkup(
      createElement(PeriodSummary, {
        projectId: 'o1',
        search: 'periodo=mes',
        title: 'Despesas de dezembro',
        plan: { ...plan, pro: true },
      }),
    );
    expect(html).not.toContain('selo-pro');
  });

  it('without both dates, shows nothing', () => {
    expect(
      renderToStaticMarkup(
        createElement(PeriodSummary, { projectId: 'o1', search: null, title: 'x', plan: plan }),
      ),
    ).toBe('');
  });
});
