// Bug #101: na tela "Editar pessoa", a barra com "Salvar pessoa" cobria o topo
// de "Tirar da equipe". A .barra-acoes tem margem negativa embaixo para
// encostar no fim da tela quando é a última coisa da página; com um botão
// depois dela, a barra invadia esse botão. Estes testes conferem que a barra
// da edição perde essa margem e que "Tirar da equipe" fica afastado dela.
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

const { MemberForm: FormularioDaPessoa } = await import('@/app/(app)/obras/[id]/equipe/person-form');

const COMPONENTES = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'components.css'),
  'utf8',
);
const OBRA = '11111111-1111-4111-8111-111111111111';
const PESSOA = { id: '22222222-2222-4222-8222-222222222222', name: 'Tião', jobTitle: 'Pedreiro' };

function regra(seletor: string): string {
  const inicio = COMPONENTES.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe`);
  return COMPONENTES.slice(inicio, COMPONENTES.indexOf('}', inicio));
}

function classesDaBarra(html: string): string {
  const classes = html.match(/class="(barra-acoes[^"]*)"/)?.[1];
  if (!classes) throw new Error('a tela não tem barra de ações');
  return classes;
}

describe('barra de ações com algo depois dela (bug #101)', () => {
  it('a barra que não é a última coisa da tela não tem margem negativa embaixo', () => {
    expect(regra('.barra-acoes--antes-do-fim')).toContain('margin-bottom: 0;');
    expect(COMPONENTES.indexOf('\n.barra-acoes--antes-do-fim {')).toBeGreaterThan(
      COMPONENTES.indexOf('\n.barra-acoes {'),
    );
  });

  it('o que vem depois da barra fica afastado dela', () => {
    expect(regra('.depois-da-barra')).toMatch(/margin-top: var\(--espaco-\d+\);/);
  });

  it('Editar pessoa: a barra perde a margem e "Tirar da equipe" vem afastado', () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDaPessoa, {
        projectId: OBRA,
        projectName: 'Casa',
        from: undefined,
        member: PESSOA,
      }),
    );
    expect(classesDaBarra(html)).toContain('barra-acoes--antes-do-fim');
    const tirar = html.indexOf('Tirar da equipe');
    const bloco = html.lastIndexOf('<div class="pilha depois-da-barra">', tirar);
    expect(bloco).toBeGreaterThan(html.indexOf('Salvar pessoa'));
  });

  it('Nova pessoa: a barra é a última coisa e continua encostando no fim da tela', () => {
    const html = renderToStaticMarkup(
      createElement(FormularioDaPessoa, { projectId: OBRA, projectName: 'Casa', from: 'hoje' }),
    );
    expect(classesDaBarra(html)).not.toContain('barra-acoes--antes-do-fim');
  });
});
