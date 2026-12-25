import { describe, expect, it } from 'vitest';
import { readDayForm, errorsSummary } from '@/app/(app)/obras/[id]/diario/validation';

function formulario(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

const valido = { data: '2026-12-16', clima: 'sol', equipe: '6', servicos: '  Concretagem da laje  ' };

describe('formulário do dia do diário', () => {
  it('lê um dia válido, com o texto sem espaços nas pontas', () => {
    expect(readDayForm(formulario(valido))).toEqual({
      ok: true,
      day: { date: '2026-12-16', weather: 'sol', crew: 6, services: 'Concretagem da laje' },
    });
  });

  it('equipe vazia vale 0', () => {
    const r = readDayForm(formulario({ ...valido, equipe: '' }));
    expect(r.ok && r.day.crew).toBe(0);
  });

  it('sem clima e sem texto: dois erros com as mensagens da tela', () => {
    const r = readDayForm(formulario({ data: '2026-12-16', equipe: '0', servicos: '   ' }));
    expect(r).toEqual({
      ok: false,
      errors: { weather: 'Escolha o clima do dia.', services: 'Conte o que foi feito hoje.' },
    });
    if (!r.ok) expect(errorsSummary(r.errors)).toBe('Faltam 2 campos.');
  });

  it('um erro só mostra a própria mensagem no topo', () => {
    const r = readDayForm(formulario({ ...valido, clima: 'neve' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(errorsSummary(r.errors)).toBe('Escolha o clima do dia.');
  });

  it.each(['-1', '1000', '2.5', 'abc', '1e2', '6; drop table'])('equipe %s é recusada', (equipe) => {
    const r = readDayForm(formulario({ ...valido, equipe }));
    expect(r).toEqual({ ok: false, errors: { crew: 'A equipe vai de 0 a 999 pessoas.' } });
  });

  it('texto vai até 500 letras', () => {
    expect(readDayForm(formulario({ ...valido, servicos: 'a'.repeat(500) })).ok).toBe(true);
    expect(readDayForm(formulario({ ...valido, servicos: 'a'.repeat(501) }))).toEqual({
      ok: false,
      errors: { services: 'Use até 500 letras.' },
    });
  });

  it('o texto é guardado como veio: HTML não é interpretado aqui, a tela escapa', () => {
    const r = readDayForm(formulario({ ...valido, servicos: '<b>laje</b>' }));
    expect(r.ok && r.day.services).toBe('<b>laje</b>');
  });

  it.each(['', '2026-02-30', '16/12/2026', 'hoje'])('data %s é recusada', (data) => {
    const r = readDayForm(formulario({ ...valido, data }));
    expect(r).toEqual({ ok: false, errors: { date: 'Escolha uma data válida.' } });
  });
});
