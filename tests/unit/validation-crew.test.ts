import { describe, expect, it } from 'vitest';
import { lerQuemVeio } from '@/app/(app)/obras/[id]/diario/validation';
import { funcaoNaTela, lerFormularioDaPessoa, MENSAGENS_DA_PESSOA } from '@/app/(app)/equipe/validation';

// Formulários da equipe (#73): "Nova pessoa" e "Quem veio hoje".

function formulario(campos: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) f.append(k, x);
  return f;
}

const ID_A = '11111111-1111-4111-8111-111111111111';
const ID_B = '22222222-2222-4222-8222-222222222222';

describe('formulário da pessoa', () => {
  it('lê nome e função do chip', () => {
    expect(lerFormularioDaPessoa(formulario({ nome: ' Zé Carlos ', funcao: 'Pedreiro' }))).toEqual({
      ok: true,
      pessoa: { name: 'Zé Carlos', jobTitle: 'Pedreiro' },
    });
  });

  it('"Outra" usa o campo "Qual função?"', () => {
    expect(
      lerFormularioDaPessoa(formulario({ nome: 'Rui', funcao: 'outra', funcao_outra: ' Gesseiro ' })),
    ).toEqual({ ok: true, pessoa: { name: 'Rui', jobTitle: 'Gesseiro' } });
    expect(lerFormularioDaPessoa(formulario({ nome: 'Rui', funcao: 'outra', funcao_outra: '  ' }))).toEqual({
      ok: false,
      erros: { funcaoOutra: MENSAGENS_DA_PESSOA.funcaoOutra },
    });
  });

  it('aponta nome e função faltando, e recusa função fora dos chips', () => {
    expect(lerFormularioDaPessoa(formulario({ nome: '', funcao: '' }))).toEqual({
      ok: false,
      erros: { nome: MENSAGENS_DA_PESSOA.nome, funcao: MENSAGENS_DA_PESSOA.funcao },
    });
    expect(lerFormularioDaPessoa(formulario({ nome: 'Rui', funcao: 'Astronauta' }))).toMatchObject({
      ok: false,
      erros: { funcao: MENSAGENS_DA_PESSOA.funcao },
    });
    expect(lerFormularioDaPessoa(formulario({ nome: 'a'.repeat(81), funcao: 'Pedreiro' }))).toMatchObject({
      ok: false,
      erros: { nome: MENSAGENS_DA_PESSOA.nomeLongo },
    });
  });

  it('a função cadastrada volta como chip ou como "outra"', () => {
    expect(funcaoNaTela('Servente')).toEqual({ funcao: 'Servente', funcaoOutra: '' });
    expect(funcaoNaTela('Gesseiro')).toEqual({ funcao: 'outra', funcaoOutra: 'Gesseiro' });
  });
});

describe('formulário de quem veio', () => {
  it('lê as caixas marcadas, sem repetir, e os avulsos', () => {
    expect(lerQuemVeio(formulario({ veio: [ID_A, ID_B, ID_A], avulsos: '2' }))).toEqual({
      ok: true,
      quem: { pessoaIds: [ID_A, ID_B], avulsos: 2 },
    });
    expect(lerQuemVeio(formulario({}))).toEqual({ ok: true, quem: { pessoaIds: [], avulsos: 0 } });
  });

  it('recusa id que não é id, avulsos negativos e total acima de 999', () => {
    expect(lerQuemVeio(formulario({ veio: '1 or 1=1' })).ok).toBe(false);
    expect(lerQuemVeio(formulario({ avulsos: '-1' })).ok).toBe(false);
    expect(lerQuemVeio(formulario({ veio: ID_A, avulsos: '999' })).ok).toBe(false);
  });
});
