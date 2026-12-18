// Card "Despesas de [mês]" da tela do relatório (issue 105).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResumoDoPeriodo } from '@/app/(app)/obras/[id]/relatorio/resumo-do-periodo';
import {
  lancamentosDoResumo,
  nomeDaLinhaDeEtapa,
  percentualDoResumo,
  textoDoPdf,
} from '@/app/(app)/obras/[id]/relatorio/textos-do-resumo';

describe('textos do resumo do relatório', () => {
  it('percentual, lançamentos e etapa arquivada', () => {
    expect(percentualDoResumo(284)).toBe('28,4%');
    expect(percentualDoResumo(0)).toBe('0,0%');
    expect(lancamentosDoResumo(1)).toBe('1 lançamento');
    expect(lancamentosDoResumo(0)).toBe('0 lançamentos');
    expect(nomeDaLinhaDeEtapa({ nome: 'Reboco', arquivada: true })).toBe('Reboco (arquivada)');
    expect(nomeDaLinhaDeEtapa({ nome: 'Sem etapa', arquivada: false })).toBe('Sem etapa');
  });

  it('o texto do PDF muda com o plano', () => {
    expect(textoDoPdf(true)).toBe(
      'O PDF traz os totais por categoria e por etapa e a lista de lançamentos do período. Não traz as fotos dos comprovantes.',
    );
    expect(textoDoPdf(false)).toBe(
      'O PDF traz os totais por categoria e a lista de lançamentos do período. Não traz as fotos dos comprovantes.',
    );
  });
});

describe('card do resumo', () => {
  const plano = { pro: false, testeUsado: false, podeAssinar: true };

  it('começa carregando, com as abas; no Grátis a aba Por etapa tem o selo PRO', () => {
    const html = renderToStaticMarkup(
      createElement(ResumoDoPeriodo, {
        obraId: 'o1',
        busca: 'periodo=mes',
        titulo: 'Despesas de dezembro',
        plano,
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
      createElement(ResumoDoPeriodo, {
        obraId: 'o1',
        busca: 'periodo=mes',
        titulo: 'Despesas de dezembro',
        plano: { ...plano, pro: true },
      }),
    );
    expect(html).not.toContain('selo-pro');
  });

  it('sem as duas datas, não mostra nada', () => {
    expect(
      renderToStaticMarkup(createElement(ResumoDoPeriodo, { obraId: 'o1', busca: null, titulo: 'x', plano })),
    ).toBe('');
  });
});
