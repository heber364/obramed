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
