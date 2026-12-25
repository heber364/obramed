// Crew screens (issue 73): texts, paths and the "New person" form.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  crewNotice,
  initials,
  readOrigin,
  inCrew,
  backFromCrew,
} from '@/app/(app)/obras/[id]/equipe/crew-helpers';
import { team } from '@/i18n/pt-BR/team';

vi.mock('@/app/(app)/obras/[id]/equipe/actions', () => ({
  salvarPessoa: async () => ({}),
  tirarPessoa: async () => ({}),
  porDeVolta: async () => ({}),
}));

const { MemberForm: PersonFormView } = await import('@/app/(app)/obras/[id]/equipe/person-form');

const PROJECT = '11111111-1111-4111-8111-111111111111';

describe('crew texts (issue 73)', () => {
  it('initials: first and last word, letters only', () => {
    expect(initials('Zé Carlos')).toBe('ZC');
    expect(initials('Antônio de Souza')).toBe('AS');
    expect(initials('Ana')).toBe('A');
    expect(initials('  "Tião"  ')).toBe('T');
    expect(initials('123')).toBe('');
  });

  it('counts people in singular and plural', () => {
    expect(team.peopleCount(1)).toBe('1 pessoa');
    expect(team.peopleCount(7)).toBe('7 pessoas');
  });

  it('goes back to the form it came from, or to the diary', () => {
    expect(backFromCrew(PROJECT, readOrigin('hoje'))).toBe(`/obras/${PROJECT}/diario/hoje`);
    expect(backFromCrew(PROJECT, readOrigin('2026-12-15'))).toBe(
      `/obras/${PROJECT}/diario/2026-12-15/editar`,
    );
    expect(backFromCrew(PROJECT, readOrigin('https://outro.site'))).toBe(`/obras/${PROJECT}/diario`);
    expect(backFromCrew(PROJECT, readOrigin(['hoje']))).toBe(`/obras/${PROJECT}/diario`);
    expect(backFromCrew(PROJECT, readOrigin('2026-02-31'))).toBe(`/obras/${PROJECT}/diario`);
  });

  it('the address keeps only the origin and the notice, never the name', () => {
    expect(inCrew(PROJECT, '', undefined)).toBe(`/obras/${PROJECT}/equipe`);
    expect(inCrew(PROJECT, '/nova', 'hoje', 'outra')).toBe(`/obras/${PROJECT}/equipe/nova?de=hoje&outra=1`);
    expect(crewNotice({ salva: '1' })).toBe(team.notices.salva);
    expect(crewNotice({ salva: 'Zé' })).toBeUndefined();
    expect(crewNotice({})).toBeUndefined();
  });
});

describe('person form (issue 73)', () => {
  it('new person: name, role chips and the two save buttons', () => {
    const html = renderToStaticMarkup(
      createElement(PersonFormView, { projectId: PROJECT, projectName: 'Casa', from: 'hoje' }),
    );
    expect(html).toContain('Nova pessoa');
    expect(html).toContain('Pode ser o apelido. Ex.: Zé Carlos.');
    expect(html).toContain('role="radiogroup"');
    for (const role of ['Mestre de obras', 'Pedreiro', 'Servente', 'Pintor', 'Outra'])
      expect(html).toContain(`>${role}</button>`);
    expect(html).toContain('Salvar pessoa');
    expect(html).toContain('Salvar e adicionar outra');
    expect(html).not.toContain('Tirar da equipe');
    expect(html).not.toContain('Qual função?');
    expect(html).toContain('name="de" value="hoje"');
  });

  it('edit: a role outside the chips opens "Qual função?", and has "Tirar da equipe"', () => {
    const html = renderToStaticMarkup(
      createElement(PersonFormView, {
        projectId: PROJECT,
        projectName: 'Casa',
        from: undefined,
        member: { id: '22222222-2222-4222-8222-222222222222', name: 'Tião', jobTitle: 'Gesseiro' },
      }),
    );
    expect(html).toContain('Editar pessoa');
    expect(html).toContain('Qual função?');
    expect(html).toContain('value="Gesseiro"');
    expect(html).toMatch(/aria-checked="true"[^>]*>Outra</);
    expect(html).toContain('Tirar da equipe');
    expect(html).not.toContain('Salvar e adicionar outra');
  });
});
