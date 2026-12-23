import { describe, expect, it } from 'vitest';
import { lerFormularioDeObra } from '@/app/(app)/obras/validation';

function formulario(campos: Record<string, string>): FormData {
  const form = new FormData();
  for (const [nome, valor] of Object.entries(campos)) form.set(nome, valor);
  return form;
}

describe('formulário de obra', () => {
  it('aceita só nome e início, e deixa os opcionais vazios', () => {
    expect(lerFormularioDeObra(formulario({ nome: ' Casa Teste ', inicio: '2026-09-02' }))).toEqual({
      ok: true,
      obra: { nome: 'Casa Teste', inicio: '2026-09-02', endereco: null, valorPrevistoCentavos: null },
    });
  });

  it('converte o valor previsto para centavos', () => {
    const r = lerFormularioDeObra(
      formulario({
        nome: 'Casa Teste',
        inicio: '2026-09-02',
        endereco: 'Rua de Teste, 1',
        valorPrevisto: '250.000,00',
      }),
    );
    expect(r).toMatchObject({
      ok: true,
      obra: { endereco: 'Rua de Teste, 1', valorPrevistoCentavos: 25_000_000 },
    });
  });

  it('dá um erro por campo, com as palavras da tela', () => {
    const r = lerFormularioDeObra(formulario({ nome: '  ', inicio: '2026-02-30', valorPrevisto: 'muito' }));
    expect(r).toEqual({
      ok: false,
      erros: {
        nome: 'Informe o nome da obra.',
        inicio: 'Escolha uma data válida.',
        valorPrevisto: 'Use só números, como 250.000,00.',
      },
    });
  });

  it('recusa valor previsto zero', () => {
    const r = lerFormularioDeObra(
      formulario({ nome: 'Casa Teste', inicio: '2026-09-02', valorPrevisto: '0,00' }),
    );
    expect(r).toMatchObject({
      ok: false,
      erros: { valorPrevisto: 'Informe um valor maior que zero ou deixe em branco.' },
    });
  });

  it('recusa endereço com mais de 200 letras', () => {
    const r = lerFormularioDeObra(
      formulario({ nome: 'Casa Teste', inicio: '2026-09-02', endereco: 'a'.repeat(201) }),
    );
    expect(r).toMatchObject({ ok: false, erros: { endereco: 'Use até 200 letras no endereço.' } });
  });

  it('trata campo ausente como vazio', () => {
    const r = lerFormularioDeObra(new FormData());
    expect(r).toMatchObject({ ok: false, erros: { nome: 'Informe o nome da obra.' } });
  });
});
