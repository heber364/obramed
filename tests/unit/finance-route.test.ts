// Issue 119: the "Dinheiro" tab became "Financeiro" and the route went with it. A saved link
// with /dinheiro (the list, the detail and the edit of an entry) must land
// in the same place at /financeiro, and Next must have both routes.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { financePath } from '@/app/(app)/obras/[id]/dinheiro/finance-path';

const redirected = vi.fn((destination: string) => {
  throw new Error(`redirect:${destination}`);
});
vi.mock('next/navigation', () => ({ permanentRedirect: redirected }));

const { default: MoneyBecameFinance } = await import('@/app/(app)/obras/[id]/dinheiro/[[...caminho]]/page');

const PROJECT = '11111111-1111-4111-8111-111111111111';
const ENTRY = '22222222-2222-4222-8222-222222222222';
const FOLDER = path.resolve(import.meta.dirname, '..', '..', 'src', 'app', '(app)', 'obras', '[id]');

async function destinationFrom(
  remainder: string[] | undefined,
  search: Record<string, string | string[]> = {},
) {
  await expect(
    MoneyBecameFinance({
      params: Promise.resolve({ id: PROJECT, caminho: remainder }),
      searchParams: Promise.resolve(search),
    }),
  ).rejects.toThrow(/^redirect:/);
  return redirected.mock.calls.at(-1)?.[0];
}

describe('/dinheiro redirects to /financeiro', () => {
  it('the month list, with the parameters', async () => {
    expect(await destinationFrom(undefined)).toBe(`/obras/${PROJECT}/financeiro`);
    expect(await destinationFrom(undefined, { mes: '2026-12', filtro: 'material' })).toBe(
      `/obras/${PROJECT}/financeiro?mes=2026-12&filtro=material`,
    );
  });

  it('the detail and the edit of an entry', async () => {
    expect(await destinationFrom([ENTRY])).toBe(`/obras/${PROJECT}/financeiro/${ENTRY}`);
    expect(await destinationFrom([ENTRY, 'editar'])).toBe(`/obras/${PROJECT}/financeiro/${ENTRY}/editar`);
  });

  it('the redirect is permanent', async () => {
    await destinationFrom(undefined);
    expect(redirected).toHaveBeenCalled();
  });

  it('does not let the path leave the project', () => {
    expect(financePath(PROJECT, ['..', '..', 'entrar'], {})).toBe(`/obras/${PROJECT}/financeiro/entrar`);
    expect(financePath(PROJECT, ['a/b'], {})).toBe(`/obras/${PROJECT}/financeiro/a%2Fb`);
  });

  it('repeats a parameter that comes more than once', () => {
    expect(financePath(PROJECT, undefined, { a: ['1', '2'] })).toBe(`/obras/${PROJECT}/financeiro?a=1&a=2`);
  });
});

describe('Finance routes', () => {
  it('the new tab exists and the old one only redirects', () => {
    expect(existsSync(path.join(FOLDER, 'financeiro', 'page.tsx'))).toBe(true);
    expect(existsSync(path.join(FOLDER, 'financeiro', '[lancamentoId]', 'editar', 'page.tsx'))).toBe(true);
    expect(readdirSync(path.join(FOLDER, 'dinheiro')).sort()).toEqual(['[[...caminho]]', 'finance-path.ts']);
  });

  it('no internal link points to /dinheiro', () => {
    function files(folder: string): string[] {
      return readdirSync(folder, { withFileTypes: true }).flatMap((e) => {
        const entryPath = path.join(folder, e.name);
        return e.isDirectory() ? files(entryPath) : [entryPath];
      });
    }
    const src = path.resolve(import.meta.dirname, '..', '..', 'src');
    const withOldLink = files(src)
      .filter((a) => /\.tsx?$/.test(a) && !a.includes(`${path.sep}dinheiro${path.sep}`))
      .filter((a) => /obras\/[^'"`\s]*\/dinheiro\b/.test(readFileSync(a, 'utf8')))
      .map((a) => path.relative(src, a));
    expect(withOldLink).toEqual([]);
  });

  // Issue 144: the @folha slot has a [...resto]. With the same name as the [[...resto]] of
  // /dinheiro, Next handed the sheet value (["dinheiro"]) to the page, and
  // /obras/<id>/dinheiro went to /financeiro/dinheiro ("Entry not found").
  // Parallel routes cannot repeat the parameter name.
  it('no catch-all parameter repeats the name inside the project', () => {
    function folders(folder: string): string[] {
      return readdirSync(folder, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .flatMap((e) => [path.join(folder, e.name), ...folders(path.join(folder, e.name))]);
    }
    const names = folders(FOLDER)
      .map((p) => path.basename(p).match(/^\[\[?\.\.\.(.+?)\]\]?$/)?.[1])
      .filter((n): n is string => n !== undefined);
    expect(names.length).toBeGreaterThan(1);
    expect(new Set(names).size).toBe(names.length);
  });
});
