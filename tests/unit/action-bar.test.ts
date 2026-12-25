// Bug 54: the bar with Diary and Launch stuck to the tabs and only gained
// space at the end of the scroll. The bar is sticky: it must stop, stuck, in the
// same place where it sits when the page reaches the end. This test checks
// that in the CSS rules, with the iPhone safe area worth 0.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');
const CSS = ['tokens.css', 'globals.css', 'components.css']
  .map((file) => readFileSync(path.join(APP, file), 'utf8'))
  .join('\n');
const PX_PER_REM = 16;

function rule(selector: string): string {
  const start = CSS.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe`);
  return CSS.slice(start, CSS.indexOf('}', start));
}

function statement(selector: string, property: string): string {
  const amount = rule(selector).match(new RegExp(`\\n\\s*${property}:\\s*([^;]+);`))?.[1];
  if (!amount) throw new Error(`${selector} não tem ${property}`);
  return amount.trim();
}

/** Replaces var(--x) with the token value and env() with 0, until only a number is left. */
function expand(amount: string): string {
  let current = amount.replace(/env\([^)]*\)/g, '0px');
  for (let i = 0; i < 10 && current.includes('var('); i++) {
    current = current.replace(/var\((--[a-z0-9-]+)\)/g, (_, name: string) => statement(':root', name));
  }
  return current
    .replace(/(-?[\d.]+)rem/g, (_, n: string) => String(Number(n) * PX_PER_REM))
    .replace(/(-?[\d.]+)px/g, '$1')
    .replace(/calc\(/g, '(');
}

/** Simple arithmetic with + - * / and parentheses, in px. */
function calculate(amount: string): number {
  const parts = expand(amount).match(/-?\d+(?:\.\d+)?|[-+*/()]/g) ?? [];
  let i = 0;
  const factor = (): number => {
    const part = parts[i++];
    if (part === '(') {
      const n = sum();
      i++;
      return n;
    }
    if (part === '-') return -factor();
    return Number(part);
  };
  const product = (): number => {
    let n = factor();
    while (parts[i] === '*' || parts[i] === '/') n = parts[i++] === '*' ? n * factor() : n / factor();
    return n;
  };
  const sum = (): number => {
    let n = product();
    while (parts[i] === '+' || parts[i] === '-') n = parts[i++] === '+' ? n + product() : n - product();
    return n;
  };
  return sum();
}

/** Bottom side of a shorthand like margin or padding (1 to 4 values). */
function below(shortcut: string): string {
  const values: string[] = [];
  let level = 0;
  let current = '';
  for (const letter of shortcut) {
    if (letter === '(') level++;
    if (letter === ')') level--;
    if (letter === ' ' && level === 0) {
      values.push(current);
      current = '';
    } else current += letter;
  }
  values.push(current);
  return values[values.length >= 3 ? 2 : 0] ?? '';
}

describe('fixed action bar at the bottom (bug 54)', () => {
  it('above the tabs, stops stuck in the same place where it sits at the end of the scroll', () => {
    const bar = '.barra-acoes--sobre-barra-inferior';
    const stuck = calculate(statement(bar, 'bottom'));
    const atEnd =
      calculate(statement('body:has(.barra-inferior)', 'padding-bottom')) +
      calculate(statement(bar, 'margin-bottom'));
    expect(atEnd).toBe(stuck);
  });

  it('above the tabs, leaves space between the buttons and the tabs', () => {
    const space = calculate(statement('.barra-acoes--sobre-barra-inferior', 'padding-bottom'));
    expect(space).toBeGreaterThanOrEqual(calculate('var(--espaco-6)'));
  });

  it('without tabs, also stops stuck in the same place as the end of the scroll', () => {
    const stuck = calculate(statement('.barra-acoes', 'bottom'));
    const atEnd =
      calculate(below(statement('body', 'padding'))) + calculate(below(statement('.barra-acoes', 'margin')));
    expect(atEnd).toBe(stuck);
  });
});

describe('floating bar of the project screens (issue 116)', () => {
  it('floats: away from the edges, above the safe area and with corners of --raio-flutuante', () => {
    expect(statement('.barra-inferior', 'position')).toBe('fixed');
    expect(calculate(statement('.barra-inferior', 'left'))).toBeGreaterThan(0);
    expect(calculate(statement('.barra-inferior', 'right'))).toBeGreaterThan(0);
    expect(statement('.barra-inferior', 'bottom')).toContain('env(safe-area-inset-bottom)');
    expect(calculate(statement('.barra-inferior', 'bottom'))).toBeGreaterThan(0);
    expect(statement('.barra-inferior', 'border-radius')).toBe('var(--raio-flutuante)');
    expect(statement('.barra-inferior__mais', 'border-radius')).toBe('var(--raio-flutuante)');
  });

  it('the end of every list sits above the bar and Launch, which rises above it', () => {
    const reserved = calculate(statement('body:has(.barra-inferior)', 'padding-bottom'));
    const busy =
      calculate(statement('.barra-inferior', 'bottom')) +
      calculate(statement('.barra-inferior', 'height')) -
      calculate(statement('.barra-inferior__mais', 'top'));
    expect(reserved).toBeGreaterThanOrEqual(busy);
  });

  it('the buttons above the bar sit above Launch, without touching it', () => {
    const slack = calculate(statement('.barra-acoes--sobre-barra-inferior', 'padding-bottom'));
    expect(slack).toBeGreaterThan(-calculate(statement('.barra-inferior__mais', 'top')));
  });

  it('the tabs and Launch have a 48 px touch target', () => {
    expect(calculate(statement('.barra-inferior', 'height'))).toBeGreaterThanOrEqual(48);
    expect(statement('.barra-inferior a,\n.barra-inferior__lancar', 'min-height')).toBe(
      'var(--alvo-de-toque)',
    );
    expect(calculate(statement('.barra-inferior__mais', 'width'))).toBeGreaterThanOrEqual(48);
  });

  it('disappears with the keyboard open, and the buttons drop to the end of the screen', () => {
    expect(CSS).toMatch(/html\[data-teclado='aberto'\] \.barra-inferior,[^{]*\{\s*display: none;/);
    expect(CSS).toMatch(/html\[data-teclado='aberto'\] \.barra-acoes--sobre-barra-inferior \{\s*bottom: 0;/);
  });
});

describe('floating bar on the iPhone (bug from the 20/12 test)', () => {
  const LAYOUT = readFileSync(path.join(APP, 'layout.tsx'), 'utf8');

  it('the viewport covers the whole screen, so env(safe-area-inset-bottom) works on the iPhone', () => {
    expect(LAYOUT).toMatch(/export const viewport: Viewport = \{[^}]*viewportFit: 'cover'/);
  });

  it('the bar respects the safe area at the bottom, and the body reserves the same space', () => {
    expect(statement('.barra-inferior', 'bottom')).toContain('env(safe-area-inset-bottom)');
    expect(statement('body:has(.barra-inferior)', 'padding-bottom')).toContain('env(safe-area-inset-bottom)');
  });

  it('Launch uses the same grid as the other tabs: the name stays on the line of the others', () => {
    // A single rule for Launch, the one it shares with the tabs (on the iPhone, the
    // second flex rule pushed the name up and to the right).
    expect(CSS.match(/\n\.barra-inferior__lancar \{\n/g)).toHaveLength(1);
    expect(CSS).toContain('\n.barra-inferior a,\n.barra-inferior__lancar {\n');
    // The slot has the size of an icon: slot + name take up the same as icon + name.
    expect(statement('.barra-inferior__vaga', 'width')).toBe('var(--icone)');
    expect(statement('.barra-inferior__vaga', 'height')).toBe('var(--icone)');
    expect(statement('.barra-inferior__rotulo', 'position')).toBe('relative');
    expect(Number(statement('.barra-inferior__rotulo', 'z-index'))).toBeGreaterThan(0);
  });

  it('the yellow square is explicitly centered and ends before the name', () => {
    expect(statement('.barra-inferior__mais', 'left')).toBe('50%');
    expect(calculate(statement('.barra-inferior__mais', 'margin-left'))).toBe(
      -calculate(statement('.barra-inferior__mais', 'width')) / 2,
    );
    expect(statement('.barra-inferior__mais', 'justify-content')).toBe('center');
    expect(statement('.barra-inferior__mais', 'align-items')).toBe('center');
    // In the grid, slot + gap + name are centered in the tab height.
    const height = calculate(statement('.barra-inferior', 'height')) - 2 * calculate('var(--borda-grossa)');
    const content =
      calculate('var(--icone)') + calculate('var(--espaco-1)') + calculate('var(--fonte-tamanho-aba)');
    const nameStart = (height - content) / 2 + calculate('var(--icone)') + calculate('var(--espaco-1)');
    const squareEnd =
      calculate(statement('.barra-inferior__mais', 'top')) +
      calculate(statement('.barra-inferior__mais', 'height'));
    expect(squareEnd).toBeLessThanOrEqual(nameStart);
  });
});
