// Bug #65: na tela do valor do lançamento, tocar no botão da data não abria o
// calendário no celular. Era o mesmo código do bug #53 no diário: o campo de
// data ficava escondido e era aberto por código com showPicker(), que não
// funciona em todo celular. Agora o próprio campo fica por cima do botão
// (classes do #53) e recebe o toque.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DataDoLancamento, rotuloDaData } from '@/app/(app)/obras/[id]/lancar/valor/data-do-lancamento';

const FORMULARIO = readFileSync(
  path.resolve(import.meta.dirname, '../../src/app/(app)/obras/[id]/lancar/valor/formulario-valor.tsx'),
  'utf8',
);

function html(data: string, hoje: string): string {
  return renderToStaticMarkup(createElement(DataDoLancamento, { data, hoje, aoTrocar: () => {} }));
}

function entrada(data: string, hoje: string): string {
  const campo = html(data, hoje).match(/<input[^>]*type="date"[^>]*>/)?.[0];
  if (!campo) throw new Error('sem campo de data');
  return campo;
}

describe('data do lançamento (bug #65)', () => {
  it('o toque cai no próprio campo de data, que não fica escondido', () => {
    const campo = entrada('2026-12-17', '2026-12-17');
    expect(campo).toContain('class="campo-da-data__entrada"');
    expect(campo).not.toContain('so-leitor');
    expect(campo).not.toContain('aria-hidden');
    expect(campo).not.toContain('tabindex="-1"');
    expect(campo).toContain('name="data"');
    expect(campo).toContain('value="2026-12-17"');
    expect(campo).toContain('aria-label="Data: Hoje, 17/12. Toque para trocar."');
  });

  it('o campo fica dentro do mesmo envoltório do diário, por cima do botão', () => {
    expect(html('2026-12-10', '2026-12-17')).toMatch(/^<div class="campo-da-data">/);
  });

  it('não depende de um botão que abre o calendário por código', () => {
    expect(html('2026-12-10', '2026-12-17')).not.toContain('<button');
    expect(FORMULARIO).not.toContain('showPicker');
    expect(FORMULARIO).toContain('<DataDoLancamento');
  });

  it('o rótulo continua "Hoje, dd/mm" ou a data completa', () => {
    expect(rotuloDaData('2026-12-17', '2026-12-17')).toBe('Hoje, 17/12');
    expect(rotuloDaData('2026-12-10', '2026-12-17')).toBe('10/12/2026');
  });
});
