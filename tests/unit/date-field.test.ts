// Bug 53: on the phone, tapping "change" did not open the calendar. The date
// field was hidden (1 px, clipped) and opened by code with showPicker(), which does not
// work on every phone. Now the field itself sits over the button and receives the tap.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DateField } from '@/app/(app)/obras/[id]/diario/date-field';

const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'components.css'),
  'utf8',
);

function rule(selector: string): string {
  const start = CSS.indexOf(`\n${selector} {\n`);
  if (start < 0) throw new Error(`regra ${selector} não existe em components.css`);
  return CSS.slice(start, CSS.indexOf('}', start));
}

function dateField(props: { date: string; today: string; error?: string }): string {
  const html = renderToStaticMarkup(createElement(DateField, { ...props, onSwitch: () => {} }));
  const input = html.match(/<input[^>]*type="date"[^>]*>/)?.[0];
  if (!input) throw new Error('sem campo de data');
  return input;
}

describe('diary date (bug 53)', () => {
  it('the tap lands on the date field itself, which is not hidden', () => {
    const input = dateField({ date: '2026-12-17', today: '2026-12-17' });
    expect(input).toContain('class="campo-da-data__entrada"');
    expect(input).not.toContain('so-leitor');
    expect(input).not.toContain('aria-hidden');
    expect(input).not.toContain('tabindex="-1"');
    expect(input).toContain('name="data"');
    expect(input).toContain('max="2026-12-17"');
    expect(input).toContain('aria-label="Data: Hoje · Quinta, 17/12. Toque para trocar."');
  });

  it('the field covers the whole button and is invisible on top of it', () => {
    expect(rule('.campo-da-data')).toContain('position: relative;');
    const input = rule('.campo-da-data__entrada');
    expect(input).toContain('position: absolute;');
    expect(input).toContain('inset: 0;');
    expect(input).toContain('opacity: 0;');
    expect(input).not.toContain('pointer-events: none');
  });

  it('does not depend on a button that opens the calendar by code', () => {
    const html = renderToStaticMarkup(
      createElement(DateField, { date: '2026-12-16', today: '2026-12-17', onSwitch: () => {} }),
    );
    expect(html).not.toContain('<button');
  });

  it('ties the error to the field', () => {
    const input = dateField({
      date: '2026-12-18',
      today: '2026-12-17',
      error: 'Escolha um dia até hoje.',
    });
    expect(input).toContain('aria-invalid="true"');
    expect(input).toContain('aria-describedby="dia-erro-data"');
  });
});
