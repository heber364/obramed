// Bug #53: no celular, tocar em "trocar" não abria o calendário. O campo de
// data ficava escondido (1 px, recortado) e era aberto por código com
// showPicker(), que não funciona em todo celular. Agora o próprio campo fica
// por cima do botão e recebe o toque.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CampoDaData } from '@/app/(app)/obras/[id]/diario/campo-da-data';

const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'componentes.css'),
  'utf8',
);

function regra(seletor: string): string {
  const inicio = CSS.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe em componentes.css`);
  return CSS.slice(inicio, CSS.indexOf('}', inicio));
}

function campoDeData(props: { data: string; hoje: string; erro?: string }): string {
  const html = renderToStaticMarkup(createElement(CampoDaData, { ...props, aoTrocar: () => {} }));
  const entrada = html.match(/<input[^>]*type="date"[^>]*>/)?.[0];
  if (!entrada) throw new Error('sem campo de data');
  return entrada;
}

describe('data do diário (bug #53)', () => {
  it('o toque cai no próprio campo de data, que não fica escondido', () => {
    const entrada = campoDeData({ data: '2026-12-17', hoje: '2026-12-17' });
    expect(entrada).toContain('class="campo-da-data__entrada"');
    expect(entrada).not.toContain('so-leitor');
    expect(entrada).not.toContain('aria-hidden');
    expect(entrada).not.toContain('tabindex="-1"');
    expect(entrada).toContain('name="data"');
    expect(entrada).toContain('max="2026-12-17"');
    expect(entrada).toContain('aria-label="Data: Hoje · Quinta, 17/12. Toque para trocar."');
  });

  it('o campo cobre o botão inteiro e fica invisível por cima dele', () => {
    expect(regra('.campo-da-data')).toContain('position: relative;');
    const entrada = regra('.campo-da-data__entrada');
    expect(entrada).toContain('position: absolute;');
    expect(entrada).toContain('inset: 0;');
    expect(entrada).toContain('opacity: 0;');
    expect(entrada).not.toContain('pointer-events: none');
  });

  it('não depende de um botão que abre o calendário por código', () => {
    const html = renderToStaticMarkup(
      createElement(CampoDaData, { data: '2026-12-16', hoje: '2026-12-17', aoTrocar: () => {} }),
    );
    expect(html).not.toContain('<button');
  });

  it('liga o erro ao campo', () => {
    const entrada = campoDeData({
      data: '2026-12-18',
      hoje: '2026-12-17',
      erro: 'Escolha um dia até hoje.',
    });
    expect(entrada).toContain('aria-invalid="true"');
    expect(entrada).toContain('aria-describedby="dia-erro-data"');
  });
});
