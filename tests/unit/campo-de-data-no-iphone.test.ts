// Bug #60: no iPhone, o campo de data "Início da obra" passava da tela, e os
// outros campos ficavam certos. O Safari do iOS desenha o campo de data com a
// aparência do sistema: largura mínima própria e o texto no centro. Com essa
// aparência, o campo não obedece ao width: 100% e estoura a coluna. Sem a
// aparência do sistema e com min-width: 0, ele fica na largura dos outros.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function ler(arquivo: string): string {
  return readFileSync(path.resolve(import.meta.dirname, '..', '..', 'src', 'app', arquivo), 'utf8');
}

const GLOBAIS = ler('globais.css');
const COMPONENTES = ler('componentes.css');

function regra(css: string, seletor: string): string {
  const inicio = css.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe`);
  return css.slice(inicio, css.indexOf('}', inicio));
}

describe('campo de data cabe na tela do iPhone (bug #60)', () => {
  it('todo campo de data deixa a aparência do sistema e pode encolher', () => {
    const corpo = regra(GLOBAIS, "input[type='date']");
    expect(corpo).toContain('-webkit-appearance: none;');
    expect(corpo).toContain('appearance: none;');
    expect(corpo).toContain('min-width: 0;');
  });

  it('a data escrita fica à esquerda, como nos outros campos', () => {
    expect(regra(GLOBAIS, "input[type='date']::-webkit-date-and-time-value")).toContain('text-align: start;');
  });

  it('as datas De e Até do relatório dividem a linha sem crescer além dela', () => {
    expect(regra(COMPONENTES, '.datas-do-relatorio')).toContain(
      'grid-template-columns: repeat(2, minmax(0, 1fr));',
    );
  });
});
