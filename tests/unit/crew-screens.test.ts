// Telas da equipe (#73): textos, caminhos e o formulário "Nova pessoa".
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

const { MemberForm: FormularioDaPessoa } = await import('@/app/(app)/obras/[id]/equipe/person-form');

const OBRA = '11111111-1111-4111-8111-111111111111';

describe('textos da equipe (#73)', () => {
  it('iniciais: primeira e última palavra, só letras', () => {
    expect(initials('Zé Carlos')).toBe('ZC');
    expect(initials('Antônio de Souza')).toBe('AS');
    expect(initials('Ana')).toBe('A');
    expect(initials('  "Tião"  ')).toBe('T');
    expect(initials('123')).toBe('');
  });

  it('conta pessoas no singular e no plural', () => {
    expect(team.peopleCount(1)).toBe('1 pessoa');
    expect(team.peopleCount(7)).toBe('7 pessoas');
  });

  it('volta para o formulário de onde veio, ou para o diário', () => {
    expect(backFromCrew(OBRA, readOrigin('hoje'))).toBe(`/obras/${OBRA}/diario/hoje`);
    expect(backFromCrew(OBRA, readOrigin('2026-12-15'))).toBe(`/obras/${OBRA}/diario/2026-12-15/editar`);
    expect(backFromCrew(OBRA, readOrigin('https://outro.site'))).toBe(`/obras/${OBRA}/diario`);
    expect(backFromCrew(OBRA, readOrigin(['hoje']))).toBe(`/obras/${OBRA}/diario`);
    expect(backFromCrew(OBRA, readOrigin('2026-02-31'))).toBe(`/obras/${OBRA}/diario`);
  });

  it('o endereço guarda só a origem e o aviso, nunca o nome', () => {
    expect(inCrew(OBRA, '', undefined)).toBe(`/obras/${OBRA}/equipe`);
    expect(inCrew(OBRA, '/nova', 'hoje', 'outra')).toBe(`/obras/${OBRA}/equipe/nova?de=hoje&outra=1`);
    expect(crewNotice({ salva: '1' })).toBe(team.notices.salva);
    expect(crewNotice({ salva: 'Zé' })).toBeUndefined();
    expect(crewNotice({})).toBeUndefined();
  });
});

describe('formulário da pessoa (#73)', () => {
  it('nova pessoa: nome, chips de função e os dois botões de salvar', () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDaPessoa, { projectId: OBRA, projectName: 'Casa', from: 'hoje' }),
    );
    expect(html).toContain('Nova pessoa');
    expect(html).toContain('Pode ser o apelido. Ex.: Zé Carlos.');
    expect(html).toContain('role="radiogroup"');
    for (const funcao of ['Mestre de obras', 'Pedreiro', 'Servente', 'Pintor', 'Outra'])
      expect(html).toContain(`>${funcao}</button>`);
    expect(html).toContain('Salvar pessoa');
    expect(html).toContain('Salvar e adicionar outra');
    expect(html).not.toContain('Tirar da equipe');
    expect(html).not.toContain('Qual função?');
    expect(html).toContain('name="de" value="hoje"');
  });

  it('editar: função fora dos chips abre "Qual função?", e tem "Tirar da equipe"', () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDaPessoa, {
        projectId: OBRA,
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
