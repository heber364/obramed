import { describe, expect, it } from 'vitest';
import { readWhoCame } from '@/app/(app)/obras/[id]/diario/validation';
import { roleOnScreen, readPersonForm, PERSON_MESSAGES } from '@/app/(app)/equipe/validation';

// Crew forms (issue 73): "New person" and "Who came today".

function formElement(fields: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
  return f;
}

const ID_A = '11111111-1111-4111-8111-111111111111';
const ID_B = '22222222-2222-4222-8222-222222222222';

describe('person form', () => {
  it('reads name and role from the chip', () => {
    expect(readPersonForm(formElement({ nome: ' Zé Carlos ', funcao: 'Pedreiro' }))).toEqual({
      ok: true,
      person: { name: 'Zé Carlos', jobTitle: 'Pedreiro' },
    });
  });

  it('"Outra" uses the "Qual função?" field', () => {
    expect(readPersonForm(formElement({ nome: 'Rui', funcao: 'outra', funcao_outra: ' Gesseiro ' }))).toEqual(
      { ok: true, person: { name: 'Rui', jobTitle: 'Gesseiro' } },
    );
    expect(readPersonForm(formElement({ nome: 'Rui', funcao: 'outra', funcao_outra: '  ' }))).toEqual({
      ok: false,
      errors: { funcaoOutra: PERSON_MESSAGES.funcaoOutra },
    });
  });

  it('points out missing name and role, and refuses a role outside the chips', () => {
    expect(readPersonForm(formElement({ nome: '', funcao: '' }))).toEqual({
      ok: false,
      errors: { nome: PERSON_MESSAGES.nome, funcao: PERSON_MESSAGES.funcao },
    });
    expect(readPersonForm(formElement({ nome: 'Rui', funcao: 'Astronauta' }))).toMatchObject({
      ok: false,
      errors: { funcao: PERSON_MESSAGES.funcao },
    });
    expect(readPersonForm(formElement({ nome: 'a'.repeat(81), funcao: 'Pedreiro' }))).toMatchObject({
      ok: false,
      errors: { nome: PERSON_MESSAGES.nomeLongo },
    });
  });

  it('the saved role comes back as a chip or as "outra"', () => {
    expect(roleOnScreen('Servente')).toEqual({ role: 'Servente', otherRole: '' });
    expect(roleOnScreen('Gesseiro')).toEqual({ role: 'outra', otherRole: 'Gesseiro' });
  });
});

describe('who-came form', () => {
  it('reads the checked boxes, without repeating, and the loose ones', () => {
    expect(readWhoCame(formElement({ veio: [ID_A, ID_B, ID_A], avulsos: '2' }))).toEqual({
      ok: true,
      who: { memberIds: [ID_A, ID_B], oneOff: 2 },
    });
    expect(readWhoCame(formElement({}))).toEqual({ ok: true, who: { memberIds: [], oneOff: 0 } });
  });

  it('refuses an id that is not an id, negative loose ones and a total above 999', () => {
    expect(readWhoCame(formElement({ veio: '1 or 1=1' })).ok).toBe(false);
    expect(readWhoCame(formElement({ avulsos: '-1' })).ok).toBe(false);
    expect(readWhoCame(formElement({ veio: ID_A, avulsos: '999' })).ok).toBe(false);
  });
});
