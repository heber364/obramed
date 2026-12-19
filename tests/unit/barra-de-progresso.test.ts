// Bug #112: a barra dos "Primeiros passos" não subia quando um passo era
// concluído. A barra é um <span> com a largura em % no style; um <span> é
// inline, e largura não vale para elemento inline. O cálculo estava certo
// (1 de 4 = 25%), mas na tela só aparecia a borda da barra.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { resumirPassos } from '@/dominio/regras/primeiros-passos';
import { rotasDosPassos } from '@/app/(app)/primeiros-passos/textos';

vi.mock('@/app/(app)/primeiros-passos/acoes', () => ({
  fecharPrimeirosPassos: async () => {},
  reabrirPrimeirosPassos: async () => {},
}));

const { ListaDePrimeirosPassos } = await import('@/app/(app)/primeiros-passos/lista');

const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', 'src', 'app', 'componentes.css'),
  'utf8',
);

function regra(seletor: string): string {
  const inicio = CSS.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe em componentes.css`);
  return CSS.slice(inicio, CSS.indexOf('}', inicio));
}

const OBRA = '11111111-1111-4111-8111-111111111111';

describe('barra de progresso (bug #112)', () => {
  it.each(['.progresso', '.progresso__barra'])('%s é bloco, para a largura em %% valer', (seletor) => {
    expect(regra(seletor)).toContain('display: block;');
  });

  it.each([
    [{ obra: true, dia: false, foto: false, link: false }, '25%'],
    [{ obra: true, dia: true, foto: false, link: false }, '50%'],
    [{ obra: true, dia: true, foto: true, link: false }, '75%'],
  ])('nos Primeiros passos, a barra acompanha os passos feitos (%o → %s)', (feitos, largura) => {
    const html = renderToStaticMarkup(
      createElement(ListaDePrimeirosPassos, {
        passos: resumirPassos(feitos),
        rotas: rotasDosPassos(OBRA),
        obraId: OBRA,
      }),
    );
    expect(html).toContain(`class="progresso__barra" style="width:${largura}"`);
  });
});
