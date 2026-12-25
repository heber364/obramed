import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { readProgressForm, readStagesForm } from '@/app/(app)/obras/[id]/avanco/validation';
import { MAX_STAGES } from '@/domain/rules/stages';

function stageList(lines: { id?: string; name: string; weight: string }[]): FormData {
  const form = new FormData();
  for (const l of lines) {
    form.append('id', l.id ?? '');
    form.append('nome', l.name);
    form.append('peso', l.weight);
  }
  return form;
}

describe('stages form', () => {
  it('reads the rows in order; an empty id is a new stage', () => {
    const id = randomUUID();
    expect(
      readStagesForm(
        stageList([
          { id, name: '  Fundação ', weight: '40' },
          { name: 'Alvenaria', weight: '60' },
        ]),
      ),
    ).toEqual({
      ok: true,
      list: [
        { id, name: 'Fundação', weight: 40 },
        { name: 'Alvenaria', weight: 60 },
      ],
    });
  });

  it('points out the row and the field with a problem', () => {
    const r = readStagesForm(
      stageList([
        { name: 'Fundação', weight: '40' },
        { name: '   ', weight: '101' },
      ]),
    );
    expect(r).toEqual({
      ok: false,
      errors: [
        { row: 1, field: 'nome', message: 'Dê um nome para a etapa.' },
        { row: 1, field: 'peso', message: 'O peso vai de 0 a 100.' },
      ],
    });
  });

  it('refuses a negative, broken or letter weight, and a long name', () => {
    for (const peso of ['-1', '10.5', 'dez', '']) {
      const r = readStagesForm(stageList([{ name: 'Fundação', weight: peso }]));
      expect(r.ok).toBe(false);
    }
    const r = readStagesForm(stageList([{ name: 'x'.repeat(61), weight: '100' }]));
    expect(r).toEqual({
      ok: false,
      errors: [{ row: 0, field: 'nome', message: 'Use até 60 letras no nome.' }],
    });
  });

  it('refuses an id that is not a uuid and mismatched fields', () => {
    expect(readStagesForm(stageList([{ id: '1 or 1=1', name: 'Fundação', weight: '100' }]))).toEqual({
      ok: false,
      errors: [{ row: 0, field: 'lista', message: 'Confira as etapas.' }],
    });
    const form = stageList([{ name: 'Fundação', weight: '100' }]);
    form.append('nome', 'Sem peso');
    expect(readStagesForm(form).ok).toBe(false);
  });

  it('refuses a list bigger than the limit', () => {
    const lines = Array.from({ length: MAX_STAGES + 1 }, (_, i) => ({
      name: `Etapa ${i}`,
      weight: '0',
    }));
    expect(readStagesForm(stageList(lines)).ok).toBe(false);
  });
});

describe('progress form', () => {
  function progress(fields: Record<string, string>): FormData {
    const form = new FormData();
    for (const [name, amount] of Object.entries(fields)) form.set(name, amount);
    return form;
  }

  it('reads the stage, the new value and the value that was on the screen', () => {
    const stageId = randomUUID();
    expect(readProgressForm(progress({ etapaId: stageId, percentual: '60', esperado: '50' }))).toEqual({
      stageId: stageId,
      percent: 60,
      expected: 50,
    });
  });

  it('accepts a typed value off the grid of 5 (issue 71)', () => {
    const stageId = randomUUID();
    expect(readProgressForm(progress({ etapaId: stageId, percentual: '37', esperado: '35' }))).toEqual({
      stageId: stageId,
      percent: 37,
      expected: 35,
    });
    expect(
      readProgressForm(progress({ etapaId: stageId, percentual: '37,5', esperado: '35' })),
    ).toBeUndefined();
  });

  it('refuses a value outside 0 to 100, with no expected value or an invalid stage', () => {
    const stageId = randomUUID();
    expect(
      readProgressForm(progress({ etapaId: stageId, percentual: '110', esperado: '50' })),
    ).toBeUndefined();
    expect(
      readProgressForm(progress({ etapaId: stageId, percentual: '-10', esperado: '50' })),
    ).toBeUndefined();
    expect(readProgressForm(progress({ etapaId: stageId, percentual: '60' }))).toBeUndefined();
    expect(
      readProgressForm(progress({ etapaId: 'nao-e-id', percentual: '60', esperado: '50' })),
    ).toBeUndefined();
  });
});
