// Bug #54: a barra com Diário e Lançar ficava colada nas abas e só ganhava
// espaço no fim da rolagem. A barra é sticky: ela precisa parar, presa, no
// mesmo lugar em que fica quando a página chega ao fim. Este teste confere
// isso nas regras do CSS, com a área segura do iPhone valendo 0.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');
const CSS = ['tokens.css', 'globais.css', 'componentes.css']
  .map((arquivo) => readFileSync(path.join(APP, arquivo), 'utf8'))
  .join('\n');
const PX_POR_REM = 16;

function regra(seletor: string): string {
  const inicio = CSS.indexOf(`\n${seletor} {\n`);
  if (inicio < 0) throw new Error(`regra ${seletor} não existe`);
  return CSS.slice(inicio, CSS.indexOf('}', inicio));
}

function declaracao(seletor: string, propriedade: string): string {
  const valor = regra(seletor).match(new RegExp(`\\n\\s*${propriedade}:\\s*([^;]+);`))?.[1];
  if (!valor) throw new Error(`${seletor} não tem ${propriedade}`);
  return valor.trim();
}

/** Troca var(--x) pelo valor do token e env() por 0, até sobrar só número. */
function expandir(valor: string): string {
  let atual = valor.replace(/env\([^)]*\)/g, '0px');
  for (let i = 0; i < 10 && atual.includes('var('); i++) {
    atual = atual.replace(/var\((--[a-z0-9-]+)\)/g, (_, nome: string) => declaracao(':root', nome));
  }
  return atual
    .replace(/(-?[\d.]+)rem/g, (_, n: string) => String(Number(n) * PX_POR_REM))
    .replace(/(-?[\d.]+)px/g, '$1')
    .replace(/calc\(/g, '(');
}

/** Conta simples com + - * / e parênteses, em px. */
function calcular(valor: string): number {
  const partes = expandir(valor).match(/-?\d+(?:\.\d+)?|[-+*/()]/g) ?? [];
  let i = 0;
  const fator = (): number => {
    const parte = partes[i++];
    if (parte === '(') {
      const n = soma();
      i++;
      return n;
    }
    if (parte === '-') return -fator();
    return Number(parte);
  };
  const produto = (): number => {
    let n = fator();
    while (partes[i] === '*' || partes[i] === '/') n = partes[i++] === '*' ? n * fator() : n / fator();
    return n;
  };
  const soma = (): number => {
    let n = produto();
    while (partes[i] === '+' || partes[i] === '-') n = partes[i++] === '+' ? n + produto() : n - produto();
    return n;
  };
  return soma();
}

/** Lado de baixo de um atalho como margin ou padding (1 a 4 valores). */
function embaixo(atalho: string): string {
  const valores: string[] = [];
  let nivel = 0;
  let atual = '';
  for (const letra of atalho) {
    if (letra === '(') nivel++;
    if (letra === ')') nivel--;
    if (letra === ' ' && nivel === 0) {
      valores.push(atual);
      atual = '';
    } else atual += letra;
  }
  valores.push(atual);
  return valores[valores.length >= 3 ? 2 : 0] ?? '';
}

describe('barra de ações fixa no rodapé (bug #54)', () => {
  it('acima das abas, para presa no mesmo lugar em que fica no fim da rolagem', () => {
    const barra = '.barra-acoes--sobre-barra-inferior';
    const presa = calcular(declaracao(barra, 'bottom'));
    const noFim =
      calcular(declaracao('body:has(.barra-inferior)', 'padding-bottom')) +
      calcular(declaracao(barra, 'margin-bottom'));
    expect(noFim).toBe(presa);
  });

  it('acima das abas, deixa espaço entre os botões e as abas', () => {
    const espaco = calcular(declaracao('.barra-acoes--sobre-barra-inferior', 'padding-bottom'));
    expect(espaco).toBeGreaterThanOrEqual(calcular('var(--espaco-6)'));
  });

  it('sem abas, também para presa no mesmo lugar do fim da rolagem', () => {
    const presa = calcular(declaracao('.barra-acoes', 'bottom'));
    const noFim =
      calcular(embaixo(declaracao('body', 'padding'))) +
      calcular(embaixo(declaracao('.barra-acoes', 'margin')));
    expect(noFim).toBe(presa);
  });
});

describe('barra flutuante das telas da obra (issue 116)', () => {
  it('flutua: afastada das bordas, acima da área segura e com os cantos de --raio-flutuante', () => {
    expect(declaracao('.barra-inferior', 'position')).toBe('fixed');
    expect(calcular(declaracao('.barra-inferior', 'left'))).toBeGreaterThan(0);
    expect(calcular(declaracao('.barra-inferior', 'right'))).toBeGreaterThan(0);
    expect(declaracao('.barra-inferior', 'bottom')).toContain('env(safe-area-inset-bottom)');
    expect(calcular(declaracao('.barra-inferior', 'bottom'))).toBeGreaterThan(0);
    expect(declaracao('.barra-inferior', 'border-radius')).toBe('var(--raio-flutuante)');
    expect(declaracao('.barra-inferior__mais', 'border-radius')).toBe('var(--raio-flutuante)');
  });

  it('o fim de toda lista fica acima da barra e do Lançar, que sobe acima dela', () => {
    const reservado = calcular(declaracao('body:has(.barra-inferior)', 'padding-bottom'));
    const ocupado =
      calcular(declaracao('.barra-inferior', 'bottom')) +
      calcular(declaracao('.barra-inferior', 'height')) -
      calcular(declaracao('.barra-inferior__mais', 'top'));
    expect(reservado).toBeGreaterThanOrEqual(ocupado);
  });

  it('os botões acima da barra ficam acima do Lançar, sem encostar nele', () => {
    const folga = calcular(declaracao('.barra-acoes--sobre-barra-inferior', 'padding-bottom'));
    expect(folga).toBeGreaterThan(-calcular(declaracao('.barra-inferior__mais', 'top')));
  });

  it('as abas e o Lançar têm alvo de toque de 48 px', () => {
    expect(calcular(declaracao('.barra-inferior', 'height'))).toBeGreaterThanOrEqual(48);
    expect(declaracao('.barra-inferior a,\n.barra-inferior__lancar', 'min-height')).toBe(
      'var(--alvo-de-toque)',
    );
    expect(calcular(declaracao('.barra-inferior__mais', 'width'))).toBeGreaterThanOrEqual(48);
  });

  it('some com o teclado aberto, e os botões descem para o fim da tela', () => {
    expect(CSS).toMatch(/html\[data-teclado='aberto'\] \.barra-inferior,[^{]*\{\s*display: none;/);
    expect(CSS).toMatch(/html\[data-teclado='aberto'\] \.barra-acoes--sobre-barra-inferior \{\s*bottom: 0;/);
  });
});

describe('barra flutuante no iPhone (bug do teste de 20/12)', () => {
  const LAYOUT = readFileSync(path.join(APP, 'layout.tsx'), 'utf8');

  it('o viewport cobre a tela toda, para env(safe-area-inset-bottom) valer no iPhone', () => {
    expect(LAYOUT).toMatch(/export const viewport: Viewport = \{[^}]*viewportFit: 'cover'/);
  });

  it('a barra respeita a área segura embaixo, e o body reserva o mesmo espaço', () => {
    expect(declaracao('.barra-inferior', 'bottom')).toContain('env(safe-area-inset-bottom)');
    expect(declaracao('body:has(.barra-inferior)', 'padding-bottom')).toContain(
      'env(safe-area-inset-bottom)',
    );
  });

  it('o Lançar usa a mesma grade das outras abas: o nome fica na linha dos outros', () => {
    // Uma regra só para o Lançar, a que ele divide com as abas (no iPhone, a
    // segunda regra em flex deslocava o nome para cima e para a direita).
    expect(CSS.match(/\n\.barra-inferior__lancar \{\n/g)).toHaveLength(1);
    expect(CSS).toContain('\n.barra-inferior a,\n.barra-inferior__lancar {\n');
    // A vaga tem o tamanho de um ícone: vaga + nome ocupam o mesmo que ícone + nome.
    expect(declaracao('.barra-inferior__vaga', 'width')).toBe('var(--icone)');
    expect(declaracao('.barra-inferior__vaga', 'height')).toBe('var(--icone)');
    expect(declaracao('.barra-inferior__rotulo', 'position')).toBe('relative');
    expect(Number(declaracao('.barra-inferior__rotulo', 'z-index'))).toBeGreaterThan(0);
  });

  it('o quadrado amarelo fica centrado de forma explícita e termina antes do nome', () => {
    expect(declaracao('.barra-inferior__mais', 'left')).toBe('50%');
    expect(calcular(declaracao('.barra-inferior__mais', 'margin-left'))).toBe(
      -calcular(declaracao('.barra-inferior__mais', 'width')) / 2,
    );
    expect(declaracao('.barra-inferior__mais', 'justify-content')).toBe('center');
    expect(declaracao('.barra-inferior__mais', 'align-items')).toBe('center');
    // Na grade, vaga + espaço + nome ficam centrados na altura da aba.
    const altura = calcular(declaracao('.barra-inferior', 'height')) - 2 * calcular('var(--borda-grossa)');
    const conteudo =
      calcular('var(--icone)') + calcular('var(--espaco-1)') + calcular('var(--fonte-tamanho-aba)');
    const inicioDoNome = (altura - conteudo) / 2 + calcular('var(--icone)') + calcular('var(--espaco-1)');
    const fimDoQuadrado =
      calcular(declaracao('.barra-inferior__mais', 'top')) +
      calcular(declaracao('.barra-inferior__mais', 'height'));
    expect(fimDoQuadrado).toBeLessThanOrEqual(inicioDoNome);
  });
});
