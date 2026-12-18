import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { lerFormularioDeAndamento, lerFormularioDeEtapas } from '@/app/(app)/obras/[id]/avanco/validacao';
import { MAXIMO_DE_ETAPAS } from '@/dominio/regras/etapas';

function listaDeEtapas(linhas: { id?: string; nome: string; peso: string }[]): FormData {
  const form = new FormData();
  for (const l of linhas) {
    form.append('id', l.id ?? '');
    form.append('nome', l.nome);
    form.append('peso', l.peso);
  }
  return form;
}

describe('formulário de etapas', () => {
  it('lê as linhas na ordem; id vazio é etapa nova', () => {
    const id = randomUUID();
    expect(
      lerFormularioDeEtapas(
        listaDeEtapas([
          { id, nome: '  Fundação ', peso: '40' },
          { nome: 'Alvenaria', peso: '60' },
        ]),
      ),
    ).toEqual({
      ok: true,
      lista: [
        { id, nome: 'Fundação', peso: 40 },
        { nome: 'Alvenaria', peso: 60 },
      ],
    });
  });

  it('aponta a linha e o campo com problema', () => {
    const r = lerFormularioDeEtapas(
      listaDeEtapas([
        { nome: 'Fundação', peso: '40' },
        { nome: '   ', peso: '101' },
      ]),
    );
    expect(r).toEqual({
      ok: false,
      erros: [
        { linha: 1, campo: 'nome', mensagem: 'Dê um nome para a etapa.' },
        { linha: 1, campo: 'peso', mensagem: 'O peso vai de 0 a 100.' },
      ],
    });
  });

  it('recusa peso negativo, quebrado ou com letra, e nome longo', () => {
    for (const peso of ['-1', '10.5', 'dez', '']) {
      const r = lerFormularioDeEtapas(listaDeEtapas([{ nome: 'Fundação', peso }]));
      expect(r.ok).toBe(false);
    }
    const r = lerFormularioDeEtapas(listaDeEtapas([{ nome: 'x'.repeat(61), peso: '100' }]));
    expect(r).toEqual({
      ok: false,
      erros: [{ linha: 0, campo: 'nome', mensagem: 'Use até 60 letras no nome.' }],
    });
  });

  it('recusa id que não é uuid e campos desencontrados', () => {
    expect(lerFormularioDeEtapas(listaDeEtapas([{ id: '1 or 1=1', nome: 'Fundação', peso: '100' }]))).toEqual(
      {
        ok: false,
        erros: [{ linha: 0, campo: 'lista', mensagem: 'Confira as etapas.' }],
      },
    );
    const form = listaDeEtapas([{ nome: 'Fundação', peso: '100' }]);
    form.append('nome', 'Sem peso');
    expect(lerFormularioDeEtapas(form).ok).toBe(false);
  });

  it('recusa lista maior que o limite', () => {
    const linhas = Array.from({ length: MAXIMO_DE_ETAPAS + 1 }, (_, i) => ({
      nome: `Etapa ${i}`,
      peso: '0',
    }));
    expect(lerFormularioDeEtapas(listaDeEtapas(linhas)).ok).toBe(false);
  });
});

describe('formulário de andamento', () => {
  function andamento(campos: Record<string, string>): FormData {
    const form = new FormData();
    for (const [nome, valor] of Object.entries(campos)) form.set(nome, valor);
    return form;
  }

  it('lê a etapa, o novo valor e o valor que estava na tela', () => {
    const etapaId = randomUUID();
    expect(lerFormularioDeAndamento(andamento({ etapaId, percentual: '60', esperado: '50' }))).toEqual({
      etapaId,
      percentual: 60,
      esperado: 50,
    });
  });

  it('aceita valor digitado fora da grade de 5 (issue #71)', () => {
    const etapaId = randomUUID();
    expect(lerFormularioDeAndamento(andamento({ etapaId, percentual: '37', esperado: '35' }))).toEqual({
      etapaId,
      percentual: 37,
      esperado: 35,
    });
    expect(
      lerFormularioDeAndamento(andamento({ etapaId, percentual: '37,5', esperado: '35' })),
    ).toBeUndefined();
  });

  it('recusa valor fora de 0 a 100, sem esperado ou etapa inválida', () => {
    const etapaId = randomUUID();
    expect(
      lerFormularioDeAndamento(andamento({ etapaId, percentual: '110', esperado: '50' })),
    ).toBeUndefined();
    expect(
      lerFormularioDeAndamento(andamento({ etapaId, percentual: '-10', esperado: '50' })),
    ).toBeUndefined();
    expect(lerFormularioDeAndamento(andamento({ etapaId, percentual: '60' }))).toBeUndefined();
    expect(
      lerFormularioDeAndamento(andamento({ etapaId: 'nao-e-id', percentual: '60', esperado: '50' })),
    ).toBeUndefined();
  });
});
