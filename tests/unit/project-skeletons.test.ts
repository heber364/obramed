// Issue 129: the loading skeleton of each project tab has the same header as the
// real screen (the same classes, in the same order), still announces itself to the
// screen reader and no tab preloads the whole screen.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import LoadingProgress from '@/app/(app)/obras/[id]/avanco/loading';
import LoadingDiary from '@/app/(app)/obras/[id]/diario/loading';
import LoadingFinance from '@/app/(app)/obras/[id]/financeiro/loading';
import LoadingPhotos from '@/app/(app)/obras/[id]/fotos/loading';
import LoadingProject from '@/app/(app)/obras/[id]/loading';

const FOLDER = path.resolve(__dirname, '../../src/app/(app)/obras/[id]');

const SCREENS = [
  { name: 'Início', folder: '', icons: 2 },
  { name: 'Financeiro', folder: 'financeiro', icons: 1 },
  { name: 'Diário', folder: 'diario', icons: 0 },
  // The Progress pencil only appears when there are already stages: the skeleton does not know.
  { name: 'Avanço', folder: 'avanco', icons: 0 },
  { name: 'Fotos', folder: 'fotos', icons: 1 },
];

const SKELETONS: Record<string, ComponentType> = {
  '': LoadingProject,
  financeiro: LoadingFinance,
  diario: LoadingDiary,
  avanco: LoadingProgress,
  fotos: LoadingPhotos,
};

async function skeleton(folder: string): Promise<string> {
  return renderToStaticMarkup(createElement(SKELETONS[folder]!));
}

/** The header classes, in the order they appear. */
function headerClasses(snippet: string, attribute: 'class' | 'className'): string[] {
  const start = snippet.indexOf('<header');
  const header = snippet.slice(start, snippet.indexOf('</header>', start));
  return [...header.matchAll(new RegExp(`${attribute}="([^"]+)"`, 'g'))]
    .flatMap((m) => m[1]!.split(/\s+/))
    .filter((c) => c.startsWith('cabecalho-tela'));
}

function headerIcons(html: string): number {
  const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  return (header.match(/class="botao-icone"/g) ?? []).length;
}

describe.each(SCREENS)('skeleton of $name', ({ folder, icons }) => {
  it('has the same header as the screen: title, subtitle and yellow strip', async () => {
    const screen = readFileSync(path.join(FOLDER, folder, 'page.tsx'), 'utf8');
    const html = await skeleton(folder);
    const ofScreen = headerClasses(screen, 'className');
    expect(ofScreen).toContain('cabecalho-tela');
    expect(ofScreen).toContain('cabecalho-tela__sub');
    expect(headerClasses(html, 'class')).toEqual(ofScreen);
    expect(html).toMatch(/<header[^>]*>[\s\S]*<h1/);
  });

  it('keeps the header icons in the same place, with no action', async () => {
    const html = await skeleton(folder);
    expect(headerIcons(html)).toBe(icons);
    const header = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
    expect(header).not.toContain('<a ');
    expect(header).not.toContain('<button');
  });

  it('still warns the screen reader', async () => {
    const html = await skeleton(folder);
    expect(html).toContain('<main aria-busy="true">');
    expect(html).toMatch(/role="status"/);
    expect(html).toMatch(/<h1[^>]*>(?:<span class="so-leitor">)?[A-Za-zÀ-ú ]+/);
  });
});

describe('Finance skeleton', () => {
  it('shows the same chips as the screen', async () => {
    const { CHIPS } = await import('@/app/(app)/obras/[id]/financeiro/chips');
    const html = await skeleton('financeiro');
    for (const c of CHIPS) expect(html).toContain(`>${c.label}</span>`);
    expect(html).toContain('Todas</span>');
    expect(html).toContain('class="seletor-mes"');
  });
});

describe('without preloading the whole screen (issue 129)', () => {
  function files(folder: string): string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(path.join(folder, e.name)) : [path.join(folder, e.name)],
    );
  }

  it('no prefetch={true} on the screens', () => {
    const app = path.resolve(__dirname, '../../src/app');
    const withPrefetch = files(app)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /prefetch=\{\s*true\s*\}|prefetch(?=[\s/>])(?!=)/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(app, f));
    expect(withPrefetch).toEqual([]);
  });
});
