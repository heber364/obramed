// Bug 65: on the entry value screen, tapping the date button did not open the
// calendar on the phone. It was the same code as bug 53 in the diary: the date
// field was hidden and opened by code with showPicker(), which does not work
// on every phone. Now the field itself sits over the button
// (classes of bug 53) and receives the tap.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EntryDate, dateLabel } from '@/app/(app)/obras/[id]/lancar/valor/entry-date';

const FORM = readFileSync(
  path.resolve(import.meta.dirname, '../../src/app/(app)/obras/[id]/lancar/valor/amount-form.tsx'),
  'utf8',
);

function html(data: string, todayValue: string): string {
  return renderToStaticMarkup(
    createElement(EntryDate, { date: data, today: todayValue, onSwitch: () => {} }),
  );
}

function input(data: string, todayValue: string): string {
  const field = html(data, todayValue).match(/<input[^>]*type="date"[^>]*>/)?.[0];
  if (!field) throw new Error('sem campo de data');
  return field;
}

describe('entry date (bug 65)', () => {
  it('the tap lands on the date field itself, which is not hidden', () => {
    const field = input('2026-12-17', '2026-12-17');
    expect(field).toContain('class="campo-da-data__entrada"');
    expect(field).not.toContain('so-leitor');
    expect(field).not.toContain('aria-hidden');
    expect(field).not.toContain('tabindex="-1"');
    expect(field).toContain('name="data"');
    expect(field).toContain('value="2026-12-17"');
    expect(field).toContain('aria-label="Data: Hoje, 17/12. Toque para trocar."');
  });

  it('the field sits inside the same wrapper as the diary, on top of the button', () => {
    expect(html('2026-12-10', '2026-12-17')).toMatch(/^<div class="campo-da-data">/);
  });

  it('does not depend on a button that opens the calendar by code', () => {
    expect(html('2026-12-10', '2026-12-17')).not.toContain('<button');
    expect(FORM).not.toContain('showPicker');
    expect(FORM).toContain('<EntryDate');
  });

  it('the label is still "Hoje, dd/mm" or the full date', () => {
    expect(dateLabel('2026-12-17', '2026-12-17')).toBe('Hoje, 17/12');
    expect(dateLabel('2026-12-10', '2026-12-17')).toBe('10/12/2026');
  });
});
