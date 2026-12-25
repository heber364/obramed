// Expense Stage field (issue 105): as the page 14 design asked.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { postedText } from '@/app/(app)/obras/[id]/financeiro/entry-format';
import { StageField } from '@/app/(app)/obras/[id]/lancar/valor/stage-field';
import { INVITATIONS } from '@/app/plans/helpers';

const stages = [
  { id: 'e1', name: 'Fundação' },
  { id: 'e2', name: 'Alvenaria' },
];

describe('expense Stage field', () => {
  it('on Pro, comes with the stage of the last expense and sends its id', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'pro',
        stages: stages,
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

  it('on Pro, with no stage sends empty and does not say "a mesma da última"', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'pro',
        stages: stages,
        initial: null,
        initialName: null,
        lastExpenseStage: false,
      }),
    );
    expect(html).toContain('name="etapaId" value=""');
    expect(html).toContain('Sem etapa');
    expect(html).not.toContain('a mesma da última despesa');
  });

  it('when editing, the archived stage shows with its name and is still sent', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'pro',
        stages: stages,
        initial: 'arquivada',
        initialName: 'Reboco',
        lastExpenseStage: false,
      }),
    );
    expect(html).toContain('name="etapaId" value="arquivada"');
    expect(html).toContain('Reboco (arquivada)');
  });

  it('a project without stages: notice with the link to Progress, without sending a stage', () => {
    const html = renderToStaticMarkup(
      createElement(StageField, { mode: 'sem-etapas', progress: '/obras/o1/avanco' }),
    );
    expect(html).toContain('Esta obra ainda não tem etapas');
    expect(html).toContain('href="/obras/o1/avanco"');
    expect(html).not.toContain('etapaId');
  });

  it('on Free, dashed field with the PRO badge, without sending a stage (the server keeps the stored one)', () => {
    const fresh = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'gratis',
        savedName: null,
        trialUsed: false,
        canSubscribe: true,
      }),
    );
    expect(fresh).toContain('Ligar a uma etapa');
    expect(fresh).toContain('class="selo-pro"');
    expect(fresh).toContain('campo-da-etapa--do-pro');
    expect(fresh).not.toContain('etapaId');

    const cameBack = renderToStaticMarkup(
      createElement(StageField, {
        mode: 'gratis',
        savedName: 'Alvenaria',
        trialUsed: true,
        canSubscribe: true,
      }),
    );
    expect(cameBack).toContain('Etapa: Alvenaria');
    expect(cameBack).toContain('Fica como está. Para trocar, só no Pro.');
    expect(cameBack).not.toContain('etapaId');
  });

  it('the invite uses the approved texts', () => {
    expect(INVITATIONS['despesa-por-etapa'].title).toBe('Saiba quanto você investiu em cada etapa com o Pro');
    expect(INVITATIONS['despesa-por-etapa'].text).toContain('liga cada despesa a uma etapa da obra');
  });
});

describe('notice after saving', () => {
  it('says the expense stage; without a stage, and on income, it does not', () => {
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
