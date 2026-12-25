import { describe, expect, it } from 'vitest';
import { readProjectForm } from '@/app/(app)/obras/validation';

function formElement(fields: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, amount] of Object.entries(fields)) form.set(name, amount);
  return form;
}

describe('project form', () => {
  it('accepts only name and start, and leaves the optional ones empty', () => {
    expect(readProjectForm(formElement({ nome: ' Casa Teste ', inicio: '2026-09-02' }))).toEqual({
      ok: true,
      project: { name: 'Casa Teste', startDate: '2026-09-02', address: null, amountExpectedCents: null },
    });
  });

  it('converts the expected amount to cents', () => {
    const r = readProjectForm(
      formElement({
        nome: 'Casa Teste',
        inicio: '2026-09-02',
        endereco: 'Rua de Teste, 1',
        valorPrevisto: '250.000,00',
      }),
    );
    expect(r).toMatchObject({
      ok: true,
      project: { address: 'Rua de Teste, 1', amountExpectedCents: 25_000_000 },
    });
  });

  it('gives one error per field, with the screen words', () => {
    const r = readProjectForm(formElement({ nome: '  ', inicio: '2026-02-30', valorPrevisto: 'muito' }));
    expect(r).toEqual({
      ok: false,
      errors: {
        nome: 'Informe o nome da obra.',
        inicio: 'Escolha uma data válida.',
        valorPrevisto: 'Use só números, como 250.000,00.',
      },
    });
  });

  it('refuses a zero expected amount', () => {
    const r = readProjectForm(
      formElement({ nome: 'Casa Teste', inicio: '2026-09-02', valorPrevisto: '0,00' }),
    );
    expect(r).toMatchObject({
      ok: false,
      errors: { valorPrevisto: 'Informe um valor maior que zero ou deixe em branco.' },
    });
  });

  it('refuses an address with more than 200 letters', () => {
    const r = readProjectForm(
      formElement({ nome: 'Casa Teste', inicio: '2026-09-02', endereco: 'a'.repeat(201) }),
    );
    expect(r).toMatchObject({ ok: false, errors: { endereco: 'Use até 200 letras no endereço.' } });
  });

  it('treats a missing field as empty', () => {
    const r = readProjectForm(new FormData());
    expect(r).toMatchObject({ ok: false, errors: { nome: 'Informe o nome da obra.' } });
  });
});
