// Campo Etapa da despesa (issue 105): como o design da página 14 pediu.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { postedText } from '@/app/(app)/obras/[id]/financeiro/entry-format';
import { StageField } from '@/app/(app)/obras/[id]/lancar/valor/stage-field';
import { CONVITES } from '@/app/plans/helpers';

const etapas = [
  { id: 'e1', name: 'Fundação' },
  { id: 'e2', name: 'Alvenaria' },
];

describe('campo Etapa da despesa', () => {
  it('no Pro, vem com a etapa da última despesa e manda o id dela', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'pro',
        stages: etapas,
        initial: 'e2',
        initialName: null,
        lastExpenseStage: true,
      }),
    );
    expect(html).toContain('name="etapaId" value="e2"');
    expect(html).toMatch(/Etapa: (<!-- -->)?Alvenaria/);
    expect(html).toContain('a mesma da última despesa');
    expect(html).toContain('trocar');
  });

  it('no Pro, sem etapa manda vazio e não diz "a mesma da última"', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'pro',
        stages: etapas,
        initial: null,
        initialName: null,
        lastExpenseStage: false,
      }),
    );
    expect(html).toContain('name="etapaId" value=""');
    expect(html).toContain('Sem etapa');
    expect(html).not.toContain('a mesma da última despesa');
  });

  it('na edição, a etapa arquivada aparece com o nome e continua sendo mandada', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'pro',
        stages: etapas,
        initial: 'arquivada',
        initialName: 'Reboco',
        lastExpenseStage: false,
      }),
    );
    expect(html).toContain('name="etapaId" value="arquivada"');
    expect(html).toContain('Reboco (arquivada)');
  });

  it('obra sem etapas: aviso com o link para o Avanço, sem mandar etapa', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, { mode: 'sem-etapas', progress: '/obras/o1/avanco' }),
    );
    expect(html).toContain('Esta obra ainda não tem etapas');
    expect(html).toContain('href="/obras/o1/avanco"');
    expect(html).not.toContain('etapaId');
  });

  it('no Grátis, campo tracejado com o selo PRO, sem mandar etapa (o servidor mantém a gravada)', () => {
    const novo = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'gratis',
        savedName: null,
        trialUsed: false,
        canSubscribe: true,
      }),
    );
    expect(novo).toContain('Ligar a uma etapa');
    expect(novo).toContain('class="selo-pro"');
    expect(novo).toContain('campo-da-etapa--do-pro');
    expect(novo).not.toContain('etapaId');

    const voltou = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'gratis',
        savedName: 'Alvenaria',
        trialUsed: true,
        canSubscribe: true,
      }),
    );
    expect(voltou).toContain('Etapa: Alvenaria');
    expect(voltou).toContain('Fica como está. Para trocar, só no Pro.');
    expect(voltou).not.toContain('etapaId');
  });

  it('o convite usa os textos aprovados', () => {
    expect(CONVITES['despesa-por-etapa'].titulo).toBe('Saiba quanto você investiu em cada etapa com o Pro');
    expect(CONVITES['despesa-por-etapa'].texto).toContain('liga cada despesa a uma etapa da obra');
  });
});

describe('aviso depois de salvar', () => {
  it('diz a etapa da despesa; sem etapa, e na receita, não', () => {
    expect(postedText({ type: 'despesa', amountCents: 148000, stageName: 'Alvenaria' })).toBe(
      'Despesa de R$ 1.480,00 lançada em Alvenaria.',
    );
    expect(postedText({ type: 'despesa', amountCents: 148000, stageName: null })).toBe(
      'Despesa de R$ 1.480,00 lançada.',
    );
    expect(postedText({ type: 'receita', amountCents: 100, stageName: null })).toBe(
      'Receita de R$ 1,00 lançada.',
    );
  });
});
