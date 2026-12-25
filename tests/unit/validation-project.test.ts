import { describe, expect, it } from 'vitest';
import { readProjectForm } from '@/app/(app)/obras/validation';

function formulario(campos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [nome, valor] of Object.entries(campos)) form.set(nome, valor);
  return form;
}

describe('formulário de obra', () => {
  it('aceita só nome e início, e deixa os opcionais vazios', () => {
    expect(readProjectForm(formulario({ nome: ' Casa Teste ', inicio: '2026-09-02' }))).toEqual({
      ok: true,
      project: { name: 'Casa Teste', startDate: '2026-09-02', address: null, amountExpectedCents: null },
    });
  });

  it('converte o valor previsto para centavos', () => {
    const r = readProjectForm(
      formulario({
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

  it('dá um erro por campo, com as palavras da tela', () => {
    const r = readProjectForm(formulario({ nome: '  ', inicio: '2026-02-30', valorPrevisto: 'muito' }));
    expect(r).toEqual({
      ok: false,
      errors: {
        nome: 'Informe o nome da obra.',
        inicio: 'Escolha uma data válida.',
        valorPrevisto: 'Use só números, como 250.000,00.',
      },
    });
  });

  it('recusa valor previsto zero', () => {
    const r = readProjectForm(
      formulario({ nome: 'Casa Teste', inicio: '2026-09-02', valorPrevisto: '0,00' }),
    );
    expect(r).toMatchObject({
      ok: false,
      errors: { valorPrevisto: 'Informe um valor maior que zero ou deixe em branco.' },
    });
  });

  it('recusa endereço com mais de 200 letras', () => {
    const r = readProjectForm(
      formulario({ nome: 'Casa Teste', inicio: '2026-09-02', endereco: 'a'.repeat(201) }),
    );
    expect(r).toMatchObject({ ok: false, errors: { endereco: 'Use até 200 letras no endereço.' } });
  });

  it('trata campo ausente como vazio', () => {
    const r = readProjectForm(new FormData());
    expect(r).toMatchObject({ ok: false, errors: { nome: 'Informe o nome da obra.' } });
  });
});
