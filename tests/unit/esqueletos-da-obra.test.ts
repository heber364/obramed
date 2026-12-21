// Issue 129: o esqueleto de carregamento de cada aba da obra tem o mesmo
// cabeçalho da tela de verdade (as mesmas classes, na mesma ordem), continua
// avisando o leitor de tela e nenhuma aba pré-carrega a tela inteira.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CarregandoAvanco from '@/app/(app)/obras/[id]/avanco/loading';
import CarregandoDiario from '@/app/(app)/obras/[id]/diario/loading';
import CarregandoFinanceiro from '@/app/(app)/obras/[id]/financeiro/loading';
import CarregandoFotos from '@/app/(app)/obras/[id]/fotos/loading';
import CarregandoObra from '@/app/(app)/obras/[id]/loading';

const PASTA = path.resolve(__dirname, '../../src/app/(app)/obras/[id]');

const TELAS = [
  { nome: 'Início', pasta: '', icones: 2 },
  { nome: 'Financeiro', pasta: 'financeiro', icones: 1 },
  { nome: 'Diário', pasta: 'diario', icones: 0 },
  // O lápis do Avanço só aparece quando já há etapas: o esqueleto não sabe.
  { nome: 'Avanço', pasta: 'avanco', icones: 0 },
  { nome: 'Fotos', pasta: 'fotos', icones: 1 },
];

const ESQUELETOS: Record<string, ComponentType> = {
  '': CarregandoObra,
  financeiro: CarregandoFinanceiro,
  diario: CarregandoDiario,
  avanco: CarregandoAvanco,
  fotos: CarregandoFotos,
};

async function esqueleto(pasta: string): Promise<string> {
  return renderToStaticMarkup(createElement(ESQUELETOS[pasta]!));
}

/** As classes do cabeçalho, na ordem em que aparecem. */
function classesDoCabecalho(trecho: string, atributo: 'class' | 'className'): string[] {
  const inicio = trecho.indexOf('<header');
  const cabecalho = trecho.slice(inicio, trecho.indexOf('</header>', inicio));
  return [...cabecalho.matchAll(new RegExp(`${atributo}="([^"]+)"`, 'g'))]
    .flatMap((m) => m[1]!.split(/\s+/))
    .filter((c) => c.startsWith('cabecalho-tela'));
}

function iconesDoCabecalho(html: string): number {
  const cabecalho = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  return (cabecalho.match(/class="botao-icone"/g) ?? []).length;
}

describe.each(TELAS)('esqueleto de $nome', ({ pasta, icones }) => {
  it('tem o mesmo cabeçalho da tela: título, subtítulo e faixa amarela', async () => {
    const tela = readFileSync(path.join(PASTA, pasta, 'page.tsx'), 'utf8');
    const html = await esqueleto(pasta);
    const daTela = classesDoCabecalho(tela, 'className');
    expect(daTela).toContain('cabecalho-tela');
    expect(daTela).toContain('cabecalho-tela__sub');
    expect(classesDoCabecalho(html, 'class')).toEqual(daTela);
    expect(html).toMatch(/<header[^>]*>[\s\S]*<h1/);
  });

  it('deixa os ícones do cabeçalho no mesmo lugar, sem ação', async () => {
    const html = await esqueleto(pasta);
    expect(iconesDoCabecalho(html)).toBe(icones);
    const cabecalho = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    expect(cabecalho).not.toContain('<a ');
    expect(cabecalho).not.toContain('<button');
  });

  it('continua avisando o leitor de tela', async () => {
    const html = await esqueleto(pasta);
    expect(html).toContain('<main aria-busy="true">');
    expect(html).toMatch(/role="status"/);
    expect(html).toMatch(/<h1[^>]*>(?:<span class="so-leitor">)?[A-Za-zÀ-ú ]+/);
  });
});

describe('esqueleto do Financeiro', () => {
  it('mostra os mesmos chips da tela', async () => {
    const { CHIPS } = await import('@/app/(app)/obras/[id]/financeiro/chips');
    const html = await esqueleto('financeiro');
    for (const c of CHIPS) expect(html).toContain(`>${c.rotulo}</span>`);
    expect(html).toContain('Todas</span>');
    expect(html).toContain('class="seletor-mes"');
  });
});

describe('sem pré-carregar a tela inteira (issue 129)', () => {
  function arquivos(pasta: string): string[] {
    return readdirSync(pasta, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? arquivos(path.join(pasta, e.name)) : [path.join(pasta, e.name)],
    );
  }

  it('nenhum prefetch={true} nas telas', () => {
    const app = path.resolve(__dirname, '../../src/app');
    const comPrefetch = arquivos(app)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /prefetch=\{\s*true\s*\}|prefetch(?=[\s/>])(?!=)/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(app, f));
    expect(comPrefetch).toEqual([]);
  });
});
