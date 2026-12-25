// Barra flutuante das telas da obra (issue 116): cinco itens com o Lançar no
// centro, o item atual marcado para o leitor de tela e o Lançar desligado na
// obra só para consulta. E a regra que decide se o teclado está aberto.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { opensKeyboard, KEYBOARD_SHRINK, keyboardOpen } from '@/app/(app)/obras/[id]/keyboard-open';

const navegacao = vi.hoisted(() => ({ segments: [] as string[] | null }));
vi.mock('next/navigation', () => ({ useSelectedLayoutSegments: () => navegacao.segments }));

const { ProjectTabs: AbasDaObra, ProjectBar: BarraDaObra } =
  await import('@/app/(app)/obras/[id]/project-bar');

const OBRA = '11111111-1111-4111-8111-111111111111';

function abas(atual: 'inicio' | 'financeiro' | 'diario' | 'avanco', soConsulta = false): string {
  return renderToStaticMarkup(
    createElement(AbasDaObra, { projectId: OBRA, current: atual, readOnly: soConsulta }),
  );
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

describe('barra no layout da obra (issue 128)', () => {
  function barra(segmentos: string[] | null, soConsulta = false): string {
    navegacao.segments = segmentos;
    return renderToStaticMarkup(createElement(BarraDaObra, { projectId: OBRA, readOnly: soConsulta }));
  }

  it.each([
    [[], `/obras/${OBRA}`],
    [['__PAGE__'], `/obras/${OBRA}`],
    [['financeiro'], `/obras/${OBRA}/financeiro`],
    [['financeiro', '__PAGE__?{"mes":"2026-12"}'], `/obras/${OBRA}/financeiro`],
    [['diario'], `/obras/${OBRA}/diario`],
    [['avanco'], `/obras/${OBRA}/avanco`],
    [['fotos'], `/obras/${OBRA}`],
  ])('a aba marcada sai do endereço (%j)', (segmentos, caminho) => {
    const html = barra(segmentos);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain(`aria-current="page" href="${caminho}"`);
  });

  it.each([
    [['dados']],
    [['equipe']],
    [['relatorio']],
    [['lancar']],
    [['lancar', 'valor']],
    [['financeiro', '22222222-2222-4222-8222-222222222222']],
    [['diario', 'hoje']],
    [['avanco', 'etapas']],
    [['constructor']],
    [null],
  ])('não aparece fora das cinco telas (%j)', (segmentos) => {
    expect(barra(segmentos)).toBe('');
  });

  it('o Lançar segue o "só para consulta" que o layout leu', () => {
    expect(barra(['financeiro'], true)).toMatch(/<span class="barra-inferior__lancar" aria-disabled="true"/);
    expect(barra(['financeiro'], false)).toContain(`href="/obras/${OBRA}/lancar"`);
  });
});

describe('a barra fica parada ao trocar de aba (issue 128)', () => {
  const PASTA = path.resolve(__dirname, '../../src/app/(app)/obras/[id]');

  function arquivos(pasta: string): string[] {
    return readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? arquivos(path.join(pasta, e.name)) : [path.join(pasta, e.name)],
    );
  }

  it('nenhuma tela da obra desenha a barra: só o layout', () => {
    const comBarra = arquivos(PASTA)
      .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('project-bar.tsx'))
      .filter((f) => /<ProjectBar|ProjectTabs|from '\.{1,2}\/project-bar'/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(PASTA, f));
    expect(comBarra).toEqual(['layout.tsx']);
  });

  it('o layout desenha a barra entre a tela e a folha do Lançar', () => {
    const layout = readFileSync(path.join(PASTA, 'layout.tsx'), 'utf8');
    const tela = layout.indexOf('{children}');
    const aBarra = layout.indexOf('<ProjectBar');
    const folha = layout.indexOf('{sheet}');
    expect(tela).toBeGreaterThan(-1);
    expect(aBarra).toBeGreaterThan(tela);
    expect(folha).toBeGreaterThan(aBarra);
  });

  it('as cinco telas são filhas diretas desse layout, sem template nem layout no meio', () => {
    // Um template.tsx é refeito a cada navegação, e um layout próprio da aba
    // ficaria entre a barra e a tela: os dois desmontariam o que está embaixo.
    for (const tela of ['', 'financeiro', 'diario', 'avanco', 'fotos']) {
      expect(readdirSync(path.join(PASTA, tela))).toContain('page.tsx');
    }
    const extras = arquivos(PASTA)
      .map((f) => path.relative(PASTA, f))
      .filter((f) => /(^|\/)(template|layout)\.tsx$/.test(f) && f !== 'layout.tsx');
    expect(extras).toEqual([]);
  });

  it('as abas usam o Link do Next, que troca só o meio da tela', () => {
    const html = abas('inicio');
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    expect(nav.match(/<a /g)).toHaveLength(5);
    const fonte = readFileSync(path.join(PASTA, 'project-bar.tsx'), 'utf8');
    expect(fonte).toContain("import Link from 'next/link';");
    expect(fonte).not.toMatch(/<a\s/);
  });
});

describe('teclado aberto', () => {
  const base = { heightNoKeyboard: 800, editing: true };

  it('abre quando a área visível encolhe com um campo de texto em foco', () => {
    expect(keyboardOpen({ ...base, visibleHeight: 450 })).toBe(true);
  });

  it('não abre com encolhimento pequeno (barra do navegador sumindo)', () => {
    expect(keyboardOpen({ ...base, visibleHeight: 800 - KEYBOARD_SHRINK })).toBe(false);
  });

  it('não abre sem campo de texto em foco', () => {
    expect(keyboardOpen({ ...base, editing: false, visibleHeight: 450 })).toBe(false);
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
    expect(opensKeyboard(elemento)).toBe(esperado);
  });

  it('nada em foco não abre teclado', () => {
    expect(opensKeyboard(null)).toBe(false);
  });
});
