import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Screen text lives in src/i18n/pt-BR/<area>.ts (#150, step 3). Areas move one
// PR at a time; once an area is listed here, its components may not hard-code
// text again. Add the folder to MIGRATED in the PR that moves it.

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const CATALOG = path.join(ROOT, 'src', 'i18n', 'pt-BR');
const MIGRATED = [
  'src/app/(app)/primeiros-passos',
  'src/app/(app)/obras/[id]/avanco',
  'src/app/(app)/obras/[id]/relatorio',
  'src/app/(app)/obras/[id]/equipe',
  'src/app/(app)/obras/[id]/lancar',
  'src/app/(app)/obras/[id]/dinheiro',
  'src/app/(app)/obras/[id]/financeiro',
  'src/app/(app)/obras/[id]/diario',
  'src/app/(app)/obras/[id]/fotos',
  'src/app/(app)/obras/[id]/link-do-dono',
  'src/app/(app)/plano',
  'src/app/plans',
  'src/app/d/[token]',
  'src/app/entrar',
  'src/app/esqueci-a-senha',
  'src/app/cadastro',
  'src/app/sign-in-form.tsx',
  'src/app/sign-up-form.tsx',
  'src/app/access-fields.tsx',
  'src/app/project-sign.tsx',
  'src/app/(app)/obras/page.tsx',
  'src/app/(app)/obras/project-form.tsx',
  'src/app/(app)/obras/[id]/page.tsx',
  'src/app/(app)/obras/[id]/project-bar.tsx',
  'src/app/(app)/obras/[id]/error.tsx',
  'src/app/(app)/obras/[id]/loading.tsx',
  'src/app/(app)/obras/[id]/not-found.tsx',
  'src/app/(app)/obras/[id]/dados',
  'src/app/(app)/sign-out-button.tsx',
  'src/app/confirmar-email',
  'src/app/landing',
];
const TEXT_ATTRIBUTES = new Set(['aria-label', 'title', 'placeholder', 'alt']);
const LETTER = /\p{L}/u;

function filesIn(dir: string): string[] {
  // An entry of MIGRATED may also be a single file.
  if (statSync(dir).isFile()) return [dir];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? filesIn(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
}

/** Text a person would see or hear that is written straight into the JSX. */
function hardCodedText(file: string, text = readFileSync(file, 'utf8')): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && LETTER.test(node.text)) found.push(node.text.trim());
    if (
      ts.isJsxAttribute(node) &&
      TEXT_ATTRIBUTES.has(node.name.getText()) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer) &&
      LETTER.test(node.initializer.text)
    ) {
      found.push(`${node.name.getText()}="${node.initializer.text}"`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

describe('screen text catalog (src/i18n/pt-BR)', () => {
  it.each(MIGRATED)('%s has no hard-coded screen text', (dir) => {
    const tsx = filesIn(path.join(ROOT, dir)).filter((f) => f.endsWith('.tsx'));
    expect(tsx.length).toBeGreaterThan(0);
    for (const file of tsx) expect(hardCodedText(file), path.relative(ROOT, file)).toEqual([]);
  });

  it.each(MIGRATED)('%s has no texts.ts left', (dir) => {
    expect(filesIn(path.join(ROOT, dir)).filter((f) => /(^|[/-])texts\.ts$/.test(f))).toEqual([]);
  });

  it('every catalog text is filled in and trimmed', async () => {
    const modules = readdirSync(CATALOG).filter((f) => f.endsWith('.ts'));
    expect(modules.length).toBeGreaterThan(0);
    for (const name of modules) {
      const all = strings(await import(path.join(CATALOG, name)));
      expect(all.length, name).toBeGreaterThan(0);
      for (const text of all) expect(text, name).toMatch(/^\S(.*\S)?$/s);
    }
  });

  it('the guard catches hard-coded text and lets catalog text through', () => {
    const sample = `
      const T = { close: 'x' };
      const ok = (n: number) => n > 1 && <b>{T.close}</b>;
      export const A = () => <p aria-label="Fechar">Olá {ok(2)}<i title={T.close} /></p>;
    `;
    expect(hardCodedText('sample.tsx', sample)).toEqual(['aria-label="Fechar"', 'Olá']);
  });
});
