// "Who came today" in the day form (issue 73): what the screen sends on submit.
import { createElement, createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { WhoCameToday } from '@/app/(app)/obras/[id]/diario/who-came-today';
import { noSignup, dayTotal, projectTotal } from '@/app/(app)/obras/[id]/diario/diary-helpers';

const PROJECT = '11111111-1111-4111-8111-111111111111';
const ZE = '22222222-2222-4222-8222-222222222222';
const ANA = '33333333-3333-4333-8333-333333333333';

function screen(crew: Parameters<typeof WhoCameToday>[0]['crew']) {
  return renderToStaticMarkup(
    createElement(WhoCameToday, {
      projectId: PROJECT,
      origin: 'hoje',
      crew: crew,
      oneOffRef: createRef<HTMLInputElement>(),
    }),
  );
}

describe('"Quem veio hoje" texts (issue 73)', () => {
  it('sums marked and loose, without going past 999', () => {
    expect(dayTotal(5, '1')).toBe(6);
    expect(dayTotal(2, '')).toBe(2);
    expect(dayTotal(998, '5')).toBe(999);
    expect(projectTotal(6)).toBe('6 na obra');
    expect(noSignup(1)).toBe('1 sem cadastro');
  });
});

describe('"Quem veio hoje" (issue 73)', () => {
  it('with no crew: invites to register and lets you count only how many came', () => {
    const html = screen({ members: [], marked: [], oneOff: 4, yesterday: [] });
    expect(html).toContain('Cadastre a equipe uma vez');
    expect(html).toContain(`/obras/${PROJECT}/equipe/nova?de=hoje`);
    expect(html).toContain('Outros sem cadastro');
    expect(html).toContain('4 na obra');
    expect(html).toContain('name="equipe" value="4"');
    expect(html).not.toContain('Mesma equipe de ontem');
  });

  it("with a crew: list with marked, total and yesterday's shortcut", () => {
    const html = screen({
      members: [
        { id: ANA, name: 'Ana', jobTitle: 'Servente' },
        { id: ZE, name: 'Zé Carlos', jobTitle: 'Mestre de obras' },
      ],
      marked: [ZE],
      oneOff: 1,
      yesterday: [ZE, ANA],
    });
    expect(html).toContain('Zé Carlos');
    expect(html).toContain('Mestre de obras');
    expect(html).toContain(`name="veio" value="${ZE}"`);
    expect(html).not.toContain(`name="veio" value="${ANA}"`);
    expect(html).toContain('2 na obra');
    expect(html).toContain('name="equipe" value="2"');
    expect(html).toContain('name="quem_veio" value="1"');
    expect(html).toContain('Mesma equipe de ontem · 2');
    expect(html).toContain('Cadastrar ou editar a equipe');
    expect(html).toContain(`/obras/${PROJECT}/equipe?de=hoje`);
  });

  it("yesterday's shortcut does not count whoever left the crew", () => {
    const html = screen({
      members: [{ id: ZE, name: 'Zé', jobTitle: 'Pedreiro' }],
      marked: [],
      oneOff: 0,
      yesterday: [ZE, ANA],
    });
    expect(html).toContain('Mesma equipe de ontem · 1');
  });
});
