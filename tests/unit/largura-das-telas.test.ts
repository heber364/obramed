// Bug #55: depois de gerar o link do dono, a tela ficava mais larga que o
// celular. O link é um texto longo sem quebra; numa grade com coluna "auto",
// a coluna cresce até a largura do texto e leva junto tudo o que está na mesma
// pilha (botão Copiar, Mandar no WhatsApp, Revogar link). Com minmax(0, 1fr),
// a coluna fica na largura da tela e o link encolhe com reticências.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'componentes.css'),
  'utf8',
);

function regra(seletor: string): string {
  const inicio = CSS.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe em componentes.css`);
  return CSS.slice(inicio, CSS.indexOf('}', inicio));
}

describe('nada estoura a largura do celular (bug #55)', () => {
  it.each(['.pilha', '.campo'])('%s é uma grade de uma coluna que não cresce além da tela', (seletor) => {
    const corpo = regra(seletor);
    expect(corpo).toContain('display: grid;');
    expect(corpo).toContain('grid-template-columns: minmax(0, 1fr);');
  });

  it('o link encolhe com reticências ao lado do botão Copiar', () => {
    expect(regra('.campo-link')).toContain('display: flex;');
    const saida = regra('.campo-link__saida');
    expect(saida).toContain('min-width: 0;');
    expect(saida).toContain('overflow: hidden;');
    expect(saida).toContain('white-space: nowrap;');
    expect(saida).toContain('text-overflow: ellipsis;');
  });
});

// Bug #143: o cartão "Primeiros passos" passava da borda direita em 375 px. A
// grade do cartão e da lista tinha coluna "auto": o botão (nowrap) e a palavra
// mais longa do texto alargavam a coluna além da tela. A coluna precisa ser
// minmax(0, 1fr) e, em tela estreita, o botão desce para baixo do texto.
describe('cartão Primeiros passos cabe na tela (bug #143)', () => {
  it.each(['.primeiros-passos', '.primeiros-passos__lista'])(
    '%s é uma grade de uma coluna que não cresce além da tela',
    (seletor) => {
      expect(regra(seletor)).toContain('grid-template-columns: minmax(0, 1fr);');
    },
  );

  it('o botão quebra para baixo do texto em vez de espremê-lo', () => {
    expect(regra('.primeiros-passos__passo')).toContain('flex-wrap: wrap;');
    const texto = regra('.primeiros-passos__texto');
    expect(texto).toContain('min-width: 0;');
    expect(texto).toMatch(/flex: 1 1 [\d.]+rem;/);
  });
});

// Bug #142: no Financeiro, a descrição longa de um lançamento alargava a coluna
// da lista (grade com coluna "auto") e a tela passava de 375 e 390 px. A coluna
// precisa ser minmax(0, 1fr) e a descrição encolher com reticências.
describe('lista de lançamentos cabe na tela (bug #142)', () => {
  it.each(['.lista', '.grupo-dia'])('%s é uma grade de uma coluna que não cresce além da tela', (seletor) => {
    expect(regra(seletor)).toContain('grid-template-columns: minmax(0, 1fr);');
  });

  it('a descrição do lançamento encolhe com reticências ao lado do valor', () => {
    expect(regra('.lancamento__texto')).toContain('min-width: 0;');
    const sub = regra('.lancamento__sub');
    expect(sub).toContain('overflow: hidden;');
    expect(sub).toContain('text-overflow: ellipsis;');
    expect(sub).toContain('white-space: nowrap;');
  });
});
