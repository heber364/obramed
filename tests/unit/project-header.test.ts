// Issue 118: at the top of the project Home sit Share (owner link) and the
// settings icon that opens the project sheet, both with an accessible name and a 48 px
// target. The loose icons no longer have a box, but the focus is still visible.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsIcon } from '@/app/icons';

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');
const START = readFileSync(path.join(APP, '(app)', 'obras', '[id]', 'page.tsx'), 'utf8');
const CSS = readFileSync(path.join(APP, 'components.css'), 'utf8');

function rule(selector: string): string {
  const start = CSS.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe`);
  return CSS.slice(start, CSS.indexOf('}', start));
}

function header(): string {
  return START.slice(START.indexOf('<header'), START.indexOf('</header>'));
}

describe('top of the project Home', () => {
  it('Share with the owner leads to the owner link', () => {
    expect(header()).toMatch(
      /href=\{`\/obras\/\$\{project\.id\}\/link-do-dono`\}\s*aria-label=\{T\.shareWithOwner\}/,
    );
  });

  it('the settings icon opens the project sheet', () => {
    expect(header()).toMatch(/href=\{`\/obras\/\$\{project\.id\}\/dados`\} aria-label=\{T\.projectSheet\}/);
    expect(header()).toContain('<SettingsIcon />');
  });

  it('the two top buttons are 48 px icon buttons', () => {
    expect(header().match(/className="botao-icone"/g)).toHaveLength(2);
    expect(rule('.botao-icone')).toContain('width: var(--alvo-de-toque);');
    expect(rule('.botao-icone')).toContain('height: var(--alvo-de-toque);');
  });

  it('the settings icon is decorative: the name stays on the button', () => {
    const svg = renderToStaticMarkup(createElement(SettingsIcon));
    expect(svg).toContain('aria-hidden="true"');
    expect(svg.match(/<circle/g)).toHaveLength(2);
  });
});

describe('loose icons, with no box', () => {
  it('the icon button has no border', () => {
    expect(rule('.botao-icone')).toContain('border: 0;');
  });

  it('keyboard focus shows a 3 px outline, yellow on the ink', () => {
    expect(rule('.botao-icone:focus-visible')).toContain(
      'outline: var(--contorno-foco) solid var(--cor-foco);',
    );
    expect(rule('.cabecalho-tela .botao-icone:focus-visible')).toContain(
      'outline-color: var(--cor-destaque-sobre-tinta);',
    );
  });
});
