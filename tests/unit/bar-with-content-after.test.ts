// Bug 101: on the "Edit person" screen, the bar with "Save person" covered the top
// of "Remove from crew". The action bar has a negative bottom margin to
// touch the end of the screen when it is the last thing on the page; with a button
// after it, the bar invaded that button. These tests check that the edit bar
// loses that margin and that "Remove from crew" stays away from it.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/(app)/obras/[id]/equipe/actions', () => ({
  saveMember: async () => ({}),
  removeMember: async () => ({}),
  bringBack: async () => ({}),
}));

const { MemberForm: PersonFormView } = await import('@/app/(app)/obras/[id]/equipe/person-form');

const COMPONENTS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'components.css'),
  'utf8',
);
const PROJECT = '11111111-1111-4111-8111-111111111111';
const PERSON = { id: '22222222-2222-4222-8222-222222222222', name: 'Tião', jobTitle: 'Pedreiro' };

function rule(selector: string): string {
  const start = COMPONENTS.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe`);
  return COMPONENTS.slice(start, COMPONENTS.indexOf('}', start));
}

function barClasses(html: string): string {
  const classes = html.match(/class="(barra-acoes[^"]*)"/)?.[1];
  if (!classes) throw new Error('a tela não tem barra de ações');
  return classes;
}

describe('action bar with something after it (bug 101)', () => {
  it('a bar that is not the last thing on the screen has no negative bottom margin', () => {
    expect(rule('.barra-acoes--antes-do-fim')).toContain('margin-bottom: 0;');
    expect(COMPONENTS.indexOf('\n.barra-acoes--antes-do-fim {')).toBeGreaterThan(
      COMPONENTS.indexOf('\n.barra-acoes {'),
    );
  });

  it('what comes after the bar stays away from it', () => {
    expect(rule('.depois-da-barra')).toMatch(/margin-top: var\(--espaco-\d+\);/);
  });

  it('Edit person: the bar loses the margin and "Tirar da equipe" stays away', () => {
    const html = renderToStaticMarkup(
      createElement(PersonFormView, {
        projectId: PROJECT,
        projectName: 'Casa',
        from: undefined,
        member: PERSON,
      }),
    );
    expect(barClasses(html)).toContain('barra-acoes--antes-do-fim');
    const take = html.indexOf('Tirar da equipe');
    const block = html.lastIndexOf('<div class="pilha depois-da-barra">', take);
    expect(block).toBeGreaterThan(html.indexOf('Salvar pessoa'));
  });

  it('New person: the bar is the last thing and still touches the end of the screen', () => {
    const html = renderToStaticMarkup(
      createElement(PersonFormView, { projectId: PROJECT, projectName: 'Casa', from: 'hoje' }),
    );
    expect(barClasses(html)).not.toContain('barra-acoes--antes-do-fim');
  });
});
