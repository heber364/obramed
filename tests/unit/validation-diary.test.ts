import { describe, expect, it } from 'vitest';
import { lerFormularioDoDia, resumoDosErros } from '@/app/(app)/obras/[id]/diario/validation';

function formulario(campos: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

const valido = { data: '2026-12-16', clima: 'sol', equipe: '6', servicos: '  Concretagem da laje  ' };

describe('formulário do dia do diário', () => {
  it('lê um dia válido, com o texto sem espaços nas pontas', () => {
    expect(lerFormularioDoDia(formulario(valido))).toEqual({
      ok: true,
      dia: { data: '2026-12-16', clima: 'sol', equipe: 6, servicos: 'Concretagem da laje' },
    });
  });

  it('equipe vazia vale 0', () => {
    const r = lerFormularioDoDia(formulario({ ...valido, equipe: '' }));
    expect(r.ok && r.dia.equipe).toBe(0);
  });

  it('sem clima e sem texto: dois erros com as mensagens da tela', () => {
    const r = lerFormularioDoDia(formulario({ data: '2026-12-16', equipe: '0', servicos: '   ' }));
    expect(r).toEqual({
      ok: false,
      erros: { clima: 'Escolha o clima do dia.', servicos: 'Conte o que foi feito hoje.' },
    });
    if (!r.ok) expect(resumoDosErros(r.erros)).toBe('Faltam 2 campos.');
  });

  it('um erro só mostra a própria mensagem no topo', () => {
    const r = lerFormularioDoDia(formulario({ ...valido, clima: 'neve' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(resumoDosErros(r.erros)).toBe('Escolha o clima do dia.');
  });

  it.each(['-1', '1000', '2.5', 'abc', '1e2', '6; drop table'])('equipe %s é recusada', (equipe) => {
    const r = lerFormularioDoDia(formulario({ ...valido, equipe }));
    expect(r).toEqual({ ok: false, erros: { equipe: 'A equipe vai de 0 a 999 pessoas.' } });
  });

  it('texto vai até 500 letras', () => {
    expect(lerFormularioDoDia(formulario({ ...valido, servicos: 'a'.repeat(500) })).ok).toBe(true);
    expect(lerFormularioDoDia(formulario({ ...valido, servicos: 'a'.repeat(501) }))).toEqual({
      ok: false,
      erros: { servicos: 'Use até 500 letras.' },
    });
  });

  it('o texto é guardado como veio: HTML não é interpretado aqui, a tela escapa', () => {
    const r = lerFormularioDoDia(formulario({ ...valido, servicos: '<b>laje</b>' }));
    expect(r.ok && r.dia.servicos).toBe('<b>laje</b>');
  });

  it.each(['', '2026-02-30', '16/12/2026', 'hoje'])('data %s é recusada', (data) => {
    const r = lerFormularioDoDia(formulario({ ...valido, data }));
    expect(r).toEqual({ ok: false, erros: { data: 'Escolha uma data válida.' } });
  });
});
