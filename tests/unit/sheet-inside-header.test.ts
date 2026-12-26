// Bug 100: in the "Share the diary" sheet, the close button showed as an empty
// square. The sheet is a <dialog> that sits inside the day page's <header
// class="cabecalho-tela">, and the header buttons rule painted the X with the
// text-on-ink color, which is the sheet's background color. All that showed was
// the focus outline. These tests check that an icon button inside a sheet in the
// header goes back to the sheet's text color.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');
const TOKENS = readFileSync(path.join(APP, 'tokens.css'), 'utf8');
const COMPONENTS = readFileSync(path.join(APP, 'components.css'), 'utf8');

function rule(selector: string): string {
  const start = COMPONENTS.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe`);
  return COMPONENTS.slice(start, COMPONENTS.indexOf('}', start));
}

function color(selector: string): string {
  const amount = rule(selector).match(/\n\s*color:\s*([^;]+);/)?.[1];
  if (!amount) throw new Error(`${selector} não tem color`);
  return amount.trim();
}

function token(name: string): string {
  const amount = TOKENS.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1];
  if (!amount) throw new Error(`token ${name} não existe`);
  return amount.trim().toLowerCase();
}

function amountOf(expression: string): string {
  const name = expression.match(/^var\((--[a-z0-9-]+)\)$/)?.[1];
  return name ? token(name) : expression.toLowerCase();
}

describe('sheet opened from inside the header (bug 100)', () => {
  it('the X of a sheet in the header does not take the sheet background color', () => {
    const sheetBackground = amountOf(
      rule('.folha')
        .match(/\n\s*background:\s*([^;]+);/)?.[1]
        ?.trim() ?? '',
    );
    expect(amountOf(color('.cabecalho-tela dialog .botao-icone'))).not.toBe(sheetBackground);
  });

  it("the X goes back to the sheet's text color", () => {
    expect(color('.cabecalho-tela dialog .botao-icone')).toBe(color('.folha'));
  });

  it('the sheet rule comes after the header rule and weighs more', () => {
    const header = COMPONENTS.indexOf('\n.cabecalho-tela .botao-icone {\n');
    const sheet = COMPONENTS.indexOf('\n.cabecalho-tela dialog .botao-icone {\n');
    expect(header).toBeGreaterThan(-1);
    expect(sheet).toBeGreaterThan(header);
  });

  it('the pressed X is still readable over the yellow', () => {
    expect(color('.cabecalho-tela dialog .botao-icone:active')).toBe(color('.botao-icone:active'));
  });

  it('the problem existed: without the fix, the header would paint the X in the sheet background color', () => {
    expect(amountOf(color('.cabecalho-tela .botao-icone'))).toBe(amountOf('var(--cor-fundo)'));
  });
});
