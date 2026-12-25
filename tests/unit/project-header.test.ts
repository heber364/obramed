// Issue 118: no topo do Início da obra ficam o Compartilhar (link do dono) e o
// ícone de ajustes que abre a ficha da obra, os dois com nome acessível e alvo
// de 48 px. Os ícones soltos não têm mais caixa, mas o foco continua visível.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { IconeAjustes } from '@/app/icons';

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');
const INICIO = readFileSync(path.join(APP, '(app)', 'obras', '[id]', 'page.tsx'), 'utf8');
const CSS = readFileSync(path.join(APP, 'components.css'), 'utf8');

function regra(seletor: string): string {
  const inicio = CSS.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe`);
  return CSS.slice(inicio, CSS.indexOf('}', inicio));
}

function cabecalho(): string {
  return INICIO.slice(INICIO.indexOf('<header'), INICIO.indexOf('</header>'));
}

describe('topo do Início da obra', () => {
  it('Compartilhar com o dono leva ao link do dono', () => {
    expect(cabecalho()).toMatch(
      /href=\{`\/obras\/\$\{project\.id\}\/link-do-dono`\}\s*aria-label=\{T\.shareWithOwner\}/,
    );
  });

  it('o ícone de ajustes abre a ficha da obra', () => {
    expect(cabecalho()).toMatch(
      /href=\{`\/obras\/\$\{project\.id\}\/dados`\} aria-label=\{T\.projectSheet\}/,
    );
    expect(cabecalho()).toContain('<IconeAjustes />');
  });

  it('os dois botões do topo são botões de ícone de 48 px', () => {
    expect(cabecalho().match(/className="botao-icone"/g)).toHaveLength(2);
    expect(regra('.botao-icone')).toContain('width: var(--alvo-de-toque);');
    expect(regra('.botao-icone')).toContain('height: var(--alvo-de-toque);');
  });

  it('o ícone de ajustes é decorativo: o nome fica no botão', () => {
    const svg = renderToStaticMarkup(createElement(IconeAjustes));
    expect(svg).toContain('aria-hidden="true"');
    expect(svg.match(/<circle/g)).toHaveLength(2);
  });
});

describe('ícones soltos, sem caixa', () => {
  it('o botão de ícone não tem borda', () => {
    expect(regra('.botao-icone')).toContain('border: 0;');
  });

  it('o foco por teclado mostra contorno de 3 px, amarelo sobre a tinta', () => {
    expect(regra('.botao-icone:focus-visible')).toContain(
      'outline: var(--contorno-foco) solid var(--cor-foco);',
    );
    expect(regra('.cabecalho-tela .botao-icone:focus-visible')).toContain(
      'outline-color: var(--cor-destaque-sobre-tinta);',
    );
  });
});
