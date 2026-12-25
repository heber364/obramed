// Bug 60: on the iPhone, the "Project start" date field went past the screen, and the
// other fields were fine. iOS Safari draws the date field with the system
// appearance: its own minimum width and the text centered. With that
// appearance, the field ignores width: 100% and overflows the column. Without the
// system appearance and with min-width: 0, it gets the same width as the others.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function readValue(file: string): string {
  return readFileSync(path.resolve(import.meta.dirname, '..', '..', 'src', 'app', file), 'utf8');
}

const GLOBALS = readValue('globals.css');
const COMPONENTS = readValue('components.css');

function rule(css: string, selector: string): string {
  const start = css.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe`);
  return css.slice(start, css.indexOf('}', start));
}

describe('campo de data cabe na tela do iPhone (bug #60)', () => {
  it('todo campo de data deixa a aparência do sistema e pode encolher', () => {
    const body = rule(GLOBALS, "input[type='date']");
    expect(body).toContain('-webkit-appearance: none;');
    expect(body).toContain('appearance: none;');
    expect(body).toContain('min-width: 0;');
  });

  it('the written date stays on the left, as in the other fields', () => {
    expect(rule(GLOBALS, "input[type='date']::-webkit-date-and-time-value")).toContain('text-align: start;');
  });

  it('the report From and To dates share the line without growing past it', () => {
    expect(rule(COMPONENTS, '.datas-do-relatorio')).toContain(
      'grid-template-columns: repeat(2, minmax(0, 1fr));',
    );
  });
});
