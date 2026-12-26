// Bug 55: after generating the owner link, the screen got wider than the
// phone. The link is a long text with no break; in a grid with an "auto" column,
// the column grows to the width of the text and takes along everything in the same
// stack (Copy button, Send on WhatsApp, Revoke link). With minmax(0, 1fr),
// the column stays at the screen width and the link shrinks with an ellipsis.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'components.css'),
  'utf8',
);

function rule(selector: string): string {
  const start = CSS.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe em components.css`);
  return CSS.slice(start, CSS.indexOf('}', start));
}

describe('nothing overflows the phone width (bug 55)', () => {
  it.each(['.pilha', '.campo'])('%s is a one-column grid that does not grow past the screen', (selector) => {
    const body = rule(selector);
    expect(body).toContain('display: grid;');
    expect(body).toContain('grid-template-columns: minmax(0, 1fr);');
  });

  it('the link shrinks with an ellipsis next to the Copy button', () => {
    expect(rule('.campo-link')).toContain('display: flex;');
    const output = rule('.campo-link__saida');
    expect(output).toContain('min-width: 0;');
    expect(output).toContain('overflow: hidden;');
    expect(output).toContain('white-space: nowrap;');
    expect(output).toContain('text-overflow: ellipsis;');
  });
});

// Bug 143: the "First steps" card went past the right edge at 375 px. The
// card and list grid had an "auto" column: the (nowrap) button and the longest
// word of the text widened the column beyond the screen. The column must be
// minmax(0, 1fr) and, on a narrow screen, the button drops below the text.
describe('First steps card fits the screen (bug 143)', () => {
  it.each(['.primeiros-passos', '.primeiros-passos__lista'])(
    '%s é uma grade de uma coluna que não cresce além da tela',
    (selector) => {
      expect(rule(selector)).toContain('grid-template-columns: minmax(0, 1fr);');
    },
  );

  it('the button breaks below the text instead of squeezing it', () => {
    expect(rule('.primeiros-passos__passo')).toContain('flex-wrap: wrap;');
    const text = rule('.primeiros-passos__texto');
    expect(text).toContain('min-width: 0;');
    expect(text).toMatch(/flex: 1 1 [\d.]+rem;/);
  });
});

// Bug 142: in Finance, the long description of an entry widened the list column
// (grid with an "auto" column) and the screen went past 375 and 390 px. The column
// must be minmax(0, 1fr) and the description shrink with an ellipsis.
describe('entries list fits the screen (bug 142)', () => {
  it.each(['.lista', '.grupo-dia'])(
    '%s is a one-column grid that does not grow past the screen',
    (selector) => {
      expect(rule(selector)).toContain('grid-template-columns: minmax(0, 1fr);');
    },
  );

  it('the entry description shrinks with an ellipsis next to the amount', () => {
    expect(rule('.lancamento__texto')).toContain('min-width: 0;');
    const sub = rule('.lancamento__sub');
    expect(sub).toContain('overflow: hidden;');
    expect(sub).toContain('text-overflow: ellipsis;');
    expect(sub).toContain('white-space: nowrap;');
  });
});
