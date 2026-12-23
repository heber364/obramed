// Issue 119: a aba "Dinheiro" virou "Financeiro" e a rota foi junto. Link salvo
// com /dinheiro (a lista, o detalhe e a edição de um lançamento) precisa cair
// no mesmo lugar em /financeiro, e o Next precisa ter as duas rotas.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { caminhoNoFinanceiro } from '@/app/(app)/obras/[id]/dinheiro/caminho-no-financeiro';

const redirecionou = vi.fn((destino: string) => {
  throw new Error(`redirect:${destino}`);
});
vi.mock('next/navigation', () => ({ permanentRedirect: redirecionou }));

const { default: DinheiroVirouFinanceiro } =
  await import('@/app/(app)/obras/[id]/dinheiro/[[...caminho]]/page');

const OBRA = '11111111-1111-4111-8111-111111111111';
const LANCAMENTO = '22222222-2222-4222-8222-222222222222';
const PASTA = path.resolve(import.meta.dirname, '..', '..', 'src', 'app', '(app)', 'obras', '[id]');

async function destinoDe(resto: string[] | undefined, busca: Record<string, string | string[]> = {}) {
  await expect(
    DinheiroVirouFinanceiro({
      params: Promise.resolve({ id: OBRA, caminho: resto }),
      searchParams: Promise.resolve(busca),
    }),
  ).rejects.toThrow(/^redirect:/);
  return redirecionou.mock.calls.at(-1)?.[0];
}

describe('/dinheiro redireciona para /financeiro', () => {
  it('a lista do mês, com os parâmetros', async () => {
    expect(await destinoDe(undefined)).toBe(`/obras/${OBRA}/financeiro`);
    expect(await destinoDe(undefined, { mes: '2026-12', filtro: 'material' })).toBe(
      `/obras/${OBRA}/financeiro?mes=2026-12&filtro=material`,
    );
  });

  it('o detalhe e a edição de um lançamento', async () => {
    expect(await destinoDe([LANCAMENTO])).toBe(`/obras/${OBRA}/financeiro/${LANCAMENTO}`);
    expect(await destinoDe([LANCAMENTO, 'editar'])).toBe(`/obras/${OBRA}/financeiro/${LANCAMENTO}/editar`);
  });

  it('o redirecionamento é permanente', async () => {
    await destinoDe(undefined);
    expect(redirecionou).toHaveBeenCalled();
  });

  it('não deixa o caminho sair da obra', () => {
    expect(caminhoNoFinanceiro(OBRA, ['..', '..', 'entrar'], {})).toBe(`/obras/${OBRA}/financeiro/entrar`);
    expect(caminhoNoFinanceiro(OBRA, ['a/b'], {})).toBe(`/obras/${OBRA}/financeiro/a%2Fb`);
  });

  it('repete parâmetro que vem mais de uma vez', () => {
    expect(caminhoNoFinanceiro(OBRA, undefined, { a: ['1', '2'] })).toBe(`/obras/${OBRA}/financeiro?a=1&a=2`);
  });
});

describe('rotas do Financeiro', () => {
  it('a aba nova existe e a antiga só redireciona', () => {
    expect(existsSync(path.join(PASTA, 'financeiro', 'page.tsx'))).toBe(true);
    expect(existsSync(path.join(PASTA, 'financeiro', '[lancamentoId]', 'editar', 'page.tsx'))).toBe(true);
    expect(readdirSync(path.join(PASTA, 'dinheiro')).sort()).toEqual([
      '[[...caminho]]',
      'caminho-no-financeiro.ts',
    ]);
  });

  it('nenhum link interno aponta para /dinheiro', () => {
    function arquivos(pasta: string): string[] {
      return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
        const caminho = path.join(pasta, e.name);
        return e.isDirectory() ? arquivos(caminho) : [caminho];
      });
    }
    const src = path.resolve(import.meta.dirname, '..', '..', 'src');
    const comLinkVelho = arquivos(src)
      .filter((a) => /\.tsx?$/.test(a) && !a.includes(`${path.sep}dinheiro${path.sep}`))
      .filter((a) => /obras\/[^'"`\s]*\/dinheiro\b/.test(readFileSync(a, 'utf8')))
      .map((a) => path.relative(src, a));
    expect(comLinkVelho).toEqual([]);
  });

  // #144: o espaço @folha tem um [...resto]. Com o mesmo nome do [[...resto]] de
  // /dinheiro, o Next entregava o valor da folha (["dinheiro"]) à página, e
  // /obras/<id>/dinheiro ia para /financeiro/dinheiro ("Lançamento não
  // encontrado"). Rotas em paralelo não podem repetir o nome do parâmetro.
  it('nenhum parâmetro "pega-tudo" repete o nome dentro da obra', () => {
    function pastas(pasta: string): string[] {
      return readdirSync(pasta, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .flatMap((e) => [path.join(pasta, e.name), ...pastas(path.join(pasta, e.name))]);
    }
    const nomes = pastas(PASTA)
      .map((p) => path.basename(p).match(/^\[\[?\.\.\.(.+?)\]\]?$/)?.[1])
      .filter((n): n is string => n !== undefined);
    expect(nomes.length).toBeGreaterThan(1);
    expect(new Set(nomes).size).toBe(nomes.length);
  });
});
