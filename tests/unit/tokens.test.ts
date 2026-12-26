// Ensures the screens use the design tokens, so that changing the designer's
// palette means changing a single file (src/app/tokens.css).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pdfColors, theme, pdfColorTokens } from '@/app/theme';

const SRC = path.resolve(import.meta.dirname, '..', '..', 'src');
const TOKENS = path.join(SRC, 'app', 'tokens.css');
const LOOSE_COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i;

function files(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
    const entryPath = path.join(folder, e.name);
    return e.isDirectory() ? files(entryPath) : [entryPath];
  });
}

function tokenValue(name: string): string | undefined {
  const css = readFileSync(TOKENS, 'utf8');
  return css.match(new RegExp(`${name}:\\s*([^;]+);`))?.[1]?.trim();
}

// Luminância relativa e contraste como o WCAG 2.1 define.
function channel(hex: string, start: number): number {
  const c = parseInt(hex.slice(start, start + 2), 16) / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

function contrast(front: string, background: string): number {
  const [a, b] = [luminance(front), luminance(background)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function color(name: string): string {
  const amount = tokenValue(name);
  if (!amount || !/^#[0-9a-f]{6}$/i.test(amount)) throw new Error(`${name} precisa ser hex de 6 dígitos`);
  return amount;
}

// Pairs that appear on the screens. Text needs 4.5:1; control border and focus, 3:1.
const TEXT_PAIRS: [string, string][] = [
  ['--cor-texto-sobre-primaria', '--cor-primaria'],
  ['--cor-texto-sobre-primaria', '--cor-primaria-pressionada'],
  ['--cor-texto', '--cor-fundo'],
  ['--cor-texto', '--cor-superficie'],
  ['--cor-texto', '--cor-destaque-suave'],
  ['--cor-texto-suave', '--cor-fundo'],
  ['--cor-texto-suave', '--cor-superficie'],
  ['--cor-texto-suave', '--cor-superficie-desativada'],
  ['--cor-texto-sobre-tinta', '--cor-tinta'],
  ['--cor-destaque-sobre-tinta', '--cor-tinta'],
  ['--cor-superficie', '--cor-tinta'],
  ['--cor-tinta', '--cor-fundo'],
  ['--cor-tinta', '--cor-superficie'],
  ['--cor-tinta', '--cor-primaria'],
  ['--cor-sucesso', '--cor-fundo'],
  ['--cor-sucesso', '--cor-superficie'],
  ['--cor-alerta', '--cor-fundo'],
  ['--cor-alerta', '--cor-superficie'],
  ['--cor-erro', '--cor-fundo'],
  ['--cor-erro', '--cor-superficie'],
];
const OUTLINE_PAIRS: [string, string][] = [
  ['--cor-borda', '--cor-fundo'],
  ['--cor-borda', '--cor-superficie'],
  ['--cor-foco', '--cor-fundo'],
  ['--cor-foco', '--cor-primaria'],
  ['--cor-borda-forte', '--cor-fundo'],
  ['--cor-borda-forte', '--cor-superficie'],
];

describe('design tokens', () => {
  it('no loose color outside tokens.css and theme.ts', () => {
    const allowed = new Set([TOKENS, path.join(SRC, 'app', 'theme.ts')]);
    const withLooseColor = files(SRC)
      .filter((a) => /\.(css|tsx?)$/.test(a) && !allowed.has(a))
      .filter((a) => LOOSE_COLOR.test(readFileSync(a, 'utf8')))
      .map((a) => path.relative(SRC, a));
    expect(withLooseColor).toEqual([]);
  });

  it('theme.ts uses the same colors as tokens.css', () => {
    expect(theme.corPrimaria).toBe(tokenValue('--cor-primaria'));
    expect(theme.corFundo).toBe(tokenValue('--cor-fundo'));
  });

  it.each(Object.entries(pdfColorTokens))('a cor %s do PDF é igual ao token %s', (color, token) => {
    expect(pdfColors[color as keyof typeof pdfColors]).toBe(tokenValue(token));
  });

  it('tokens.css defines color, font, space and radius', () => {
    for (const name of ['--cor-primaria', '--fonte-base', '--espaco-4', '--raio-medio', '--raio-flutuante']) {
      expect(tokenValue(name), name).toBeTruthy();
    }
  });

  it.each(TEXT_PAIRS)('text %s over %s has a contrast of at least 4.5:1', (front, background) => {
    expect(contrast(color(front), color(background))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(OUTLINE_PAIRS)('outline %s over %s has a contrast of at least 3:1', (front, background) => {
    expect(contrast(color(front), color(background))).toBeGreaterThanOrEqual(3);
  });
});
