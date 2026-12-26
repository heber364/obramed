import { describe, expect, it } from 'vitest';
import { readDayForm, errorsSummary } from '@/app/(app)/obras/[id]/diario/validation';

function formElement(fields: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

const valid = { data: '2026-12-16', clima: 'sol', equipe: '6', servicos: '  Concretagem da laje  ' };

describe('diary day form', () => {
  it('reads a valid day, with the text trimmed at the ends', () => {
    expect(readDayForm(formElement(valid))).toEqual({
      ok: true,
      day: { date: '2026-12-16', weather: 'sol', crew: 6, services: 'Concretagem da laje' },
    });
  });

  it('an empty crew counts as 0', () => {
    const r = readDayForm(formElement({ ...valid, equipe: '' }));
    expect(r.ok && r.day.crew).toBe(0);
  });

  it('no weather and no text: two errors with the screen messages', () => {
    const r = readDayForm(formElement({ data: '2026-12-16', equipe: '0', servicos: '   ' }));
    expect(r).toEqual({
      ok: false,
      errors: { weather: 'Escolha o clima do dia.', services: 'Conte o que foi feito hoje.' },
    });
    if (!r.ok) expect(errorsSummary(r.errors)).toBe('Faltam 2 campos.');
  });

  it('a single error shows its own message at the top', () => {
    const r = readDayForm(formElement({ ...valid, clima: 'neve' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(errorsSummary(r.errors)).toBe('Escolha o clima do dia.');
  });

  it.each(['-1', '1000', '2.5', 'abc', '1e2', '6; drop table'])('crew %s is refused', (crew) => {
    const r = readDayForm(formElement({ ...valid, equipe: crew }));
    expect(r).toEqual({ ok: false, errors: { crew: 'A equipe vai de 0 a 999 pessoas.' } });
  });

  it('text goes up to 500 letters', () => {
    expect(readDayForm(formElement({ ...valid, servicos: 'a'.repeat(500) })).ok).toBe(true);
    expect(readDayForm(formElement({ ...valid, servicos: 'a'.repeat(501) }))).toEqual({
      ok: false,
      errors: { services: 'Use até 500 letras.' },
    });
  });

  it('the text is stored as it came: HTML is not interpreted here, the screen escapes', () => {
    const r = readDayForm(formElement({ ...valid, servicos: '<b>laje</b>' }));
    expect(r.ok && r.day.services).toBe('<b>laje</b>');
  });

  it.each(['', '2026-02-30', '16/12/2026', 'hoje'])('date %s is refused', (data) => {
    const r = readDayForm(formElement({ ...valid, data }));
    expect(r).toEqual({ ok: false, errors: { date: 'Escolha uma data válida.' } });
  });
});
