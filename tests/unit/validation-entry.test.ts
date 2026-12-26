import { describe, expect, it } from 'vitest';
import { readEntryForm } from '@/app/(app)/obras/[id]/lancar/validation';
import { todayInSaoPaulo } from '@/lib/dates';

function formElement(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, amount] of Object.entries(fields)) form.set(name, amount);
  return form;
}

const expense = { tipo: 'despesa', categoria: 'material', valorCentavos: '148000' };

describe('entry form', () => {
  it('accepts type, category and amount; date becomes today and description stays empty', () => {
    expect(readEntryForm(formElement(expense))).toEqual({
      ok: true,
      entry: {
        type: 'despesa',
        category: 'material',
        amountCents: 148_000,
        date: todayInSaoPaulo(),
        description: null,
      },
    });
  });

  it('stores date and description when they come filled in', () => {
    const r = readEntryForm(
      formElement({ ...expense, data: '2026-12-10', descricao: '  Cimento e areia  ' }),
    );
    expect(r).toMatchObject({ ok: true, entry: { date: '2026-12-10', description: 'Cimento e areia' } });
  });

  it('refuses a category that is not of the type', () => {
    const r = readEntryForm(formElement({ ...expense, categoria: 'parcela_caixa' }));
    expect(r).toEqual({ ok: false, errors: { categoria: 'Escolha uma categoria.' } });
    const income = readEntryForm(
      formElement({ tipo: 'receita', categoria: 'parcela_caixa', valorCentavos: '100' }),
    );
    expect(income.ok).toBe(true);
  });

  it('refuses a type that does not exist', () => {
    const r = readEntryForm(formElement({ ...expense, tipo: 'transferencia' }));
    expect(r).toMatchObject({ ok: false, errors: { tipo: 'Escolha despesa ou receita.' } });
  });

  it('refuses an amount that is zero, empty, with a comma, negative or above the ceiling', () => {
    for (const amountCents of ['0', '', '14,80', '-100', '1e5']) {
      const r = readEntryForm(formElement({ ...expense, valorCentavos: amountCents }));
      expect(r).toEqual({ ok: false, errors: { valorCentavos: 'Digite o valor.' } });
    }
    const above = readEntryForm(formElement({ ...expense, valorCentavos: '1000000000' }));
    expect(above).toEqual({ ok: false, errors: { valorCentavos: 'O valor vai até R$ 9.999.999,99.' } });
    const atCeiling = readEntryForm(formElement({ ...expense, valorCentavos: '999999999' }));
    expect(atCeiling.ok).toBe(true);
  });

  it('refuses a date that does not exist and a long description', () => {
    const r = readEntryForm(formElement({ ...expense, data: '2026-02-30', descricao: 'x'.repeat(121) }));
    expect(r).toEqual({
      ok: false,
      errors: { data: 'Escolha uma data válida.', descricao: 'Use até 120 letras na descrição.' },
    });
  });
});

describe('entry Stage field (issue 105)', () => {
  const stage = '0b8e5f9a-2f43-4c8e-9a3d-6d1f0c2b7e11';

  it('without the field, the stage stays as it is; empty is "Sem etapa"; otherwise, the id', () => {
    const withoutField = readEntryForm(formElement(expense));
    expect(withoutField.ok && 'stageId' in withoutField.entry).toBe(false);
    expect(readEntryForm(formElement({ ...expense, etapaId: '' }))).toMatchObject({
      ok: true,
      entry: { stageId: null },
    });
    expect(readEntryForm(formElement({ ...expense, etapaId: stage }))).toMatchObject({
      ok: true,
      entry: { stageId: stage },
    });
  });

  it('refuses a stage that is not an id and income with a stage', () => {
    expect(readEntryForm(formElement({ ...expense, etapaId: "x' or 1=1" }))).toEqual({
      ok: false,
      errors: { etapaId: 'Escolha uma etapa da lista.' },
    });
    expect(
      readEntryForm(
        formElement({ tipo: 'receita', categoria: 'parcela_caixa', valorCentavos: '100', etapaId: stage }),
      ),
    ).toEqual({ ok: false, errors: { etapaId: 'Receita não tem etapa.' } });
    // Income with an empty field passes: it is "No stage".
    expect(
      readEntryForm(
        formElement({ tipo: 'receita', categoria: 'parcela_caixa', valorCentavos: '100', etapaId: '' }),
      ).ok,
    ).toBe(true);
  });
});
