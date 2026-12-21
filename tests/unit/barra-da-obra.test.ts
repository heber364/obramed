// Barra flutuante das telas da obra (issue 116): cinco itens com o Lançar no
// centro, o item atual marcado para o leitor de tela e o Lançar desligado na
// obra só para consulta. E a regra que decide se o teclado está aberto.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { abreTeclado, ENCOLHIMENTO_DO_TECLADO, tecladoAberto } from '@/app/(app)/obras/[id]/teclado-aberto';

vi.mock('@/app/planos/so-consulta', () => ({ obraEstaSoConsulta: async () => false }));

const { AbasDaObra } = await import('@/app/(app)/obras/[id]/barra-da-obra');

const OBRA = '11111111-1111-4111-8111-111111111111';

function abas(atual: 'inicio' | 'financeiro' | 'diario' | 'avanco', soConsulta = false): string {
  return renderToStaticMarkup(createElement(AbasDaObra, { obraId: OBRA, atual, soConsulta }));
}

describe('barra da obra', () => {
  it('tem as quatro telas e o Lançar no centro', () => {
    const html = abas('inicio');
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    const itens = [...nav.matchAll(/<(?:a|span) [^>]*?(?:href="([^"]*)")?[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => tag.startsWith('<a') || tag.includes('barra-inferior__lancar'));
    expect(itens).toHaveLength(5);
    expect(itens[2]).toContain('barra-inferior__lancar');
    expect(itens[2]).toContain(`href="/obras/${OBRA}/lancar"`);
    expect(itens[2]).toContain('aria-label="Lançar despesa ou receita"');
  });

  it.each(['inicio', 'financeiro', 'diario', 'avanco'] as const)(
    'marca só a tela atual (%s) com aria-current',
    (tela) => {
      const html = abas(tela);
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
      const caminho = tela === 'inicio' ? `/obras/${OBRA}` : `/obras/${OBRA}/${tela}`;
      expect(html).toContain(`aria-current="page" href="${caminho}"`);
    },
  );

  it('na obra só para consulta, o Lançar fica na barra, desligado e sem link', () => {
    const html = abas('inicio', true);
    expect(html).not.toContain('/lancar');
    expect(html).toMatch(/<span class="barra-inferior__lancar" aria-disabled="true"/);
  });

  it('o nome "Lançar" fica num elemento próprio, também na obra só para consulta', () => {
    for (const soConsulta of [false, true]) {
      expect(abas('inicio', soConsulta)).toMatch(
        /<span class="barra-inferior__vaga" aria-hidden="true"><\/span><span class="barra-inferior__mais" aria-hidden="true">.*?<\/span><span class="barra-inferior__rotulo">Lançar<\/span>/,
      );
    }
  });

  it('o esmaecimento atrás da barra é só decoração', () => {
    expect(abas('diario')).toContain('<div class="barra-inferior__esmaecer" aria-hidden="true">');
  });
});

describe('teclado aberto', () => {
  const base = { alturaSemTeclado: 800, editando: true };

  it('abre quando a área visível encolhe com um campo de texto em foco', () => {
    expect(tecladoAberto({ ...base, alturaVisivel: 450 })).toBe(true);
  });

  it('não abre com encolhimento pequeno (barra do navegador sumindo)', () => {
    expect(tecladoAberto({ ...base, alturaVisivel: 800 - ENCOLHIMENTO_DO_TECLADO })).toBe(false);
  });

  it('não abre sem campo de texto em foco', () => {
    expect(tecladoAberto({ ...base, editando: false, alturaVisivel: 450 })).toBe(false);
  });

  it.each([
    [{ tagName: 'INPUT', type: 'text' }, true],
    [{ tagName: 'INPUT', type: 'number' }, true],
    [{ tagName: 'INPUT', type: 'email' }, true],
    [{ tagName: 'INPUT' }, true],
    [{ tagName: 'TEXTAREA' }, true],
    [{ tagName: 'DIV', isContentEditable: true }, true],
    [{ tagName: 'INPUT', type: 'checkbox' }, false],
    [{ tagName: 'INPUT', type: 'file' }, false],
    [{ tagName: 'BUTTON' }, false],
    [{ tagName: 'A' }, false],
  ])('%o abre teclado: %s', (elemento, esperado) => {
    expect(abreTeclado(elemento)).toBe(esperado);
  });

  it('nada em foco não abre teclado', () => {
    expect(abreTeclado(null)).toBe(false);
  });
});
