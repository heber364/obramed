// Floating bar of the project screens (issue 116): five items with Launch in the
// center, the current item marked for the screen reader and Launch disabled on a
// view-only project. And the rule that decides whether the keyboard is open.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { opensKeyboard, KEYBOARD_SHRINK, keyboardOpen } from '@/app/(app)/obras/[id]/keyboard-open';

const navigation = vi.hoisted(() => ({ segments: [] as string[] | null }));
vi.mock('next/navigation', () => ({ useSelectedLayoutSegments: () => navigation.segments }));

const { ProjectTabs: ProjectTabs, ProjectBar: ProjectBillingBar } =
  await import('@/app/(app)/obras/[id]/project-bar');

const PROJECT = '11111111-1111-4111-8111-111111111111';

function tabs(current: 'inicio' | 'financeiro' | 'diario' | 'avanco', readOnly = false): string {
  return renderToStaticMarkup(
    createElement(ProjectTabs, { projectId: PROJECT, current: current, readOnly: readOnly }),
  );
}

describe('project bar', () => {
  it('has the four screens and Launch in the center', () => {
    const html = tabs('inicio');
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    const items = [...nav.matchAll(/<(?:a|span) [^>]*?(?:href="([^"]*)")?[^>]*>/g)]
      .map((m) => m[0])
      .filter((tag) => tag.startsWith('<a') || tag.includes('barra-inferior__lancar'));
    expect(items).toHaveLength(5);
    expect(items[2]).toContain('barra-inferior__lancar');
    expect(items[2]).toContain(`href="/obras/${PROJECT}/lancar"`);
    expect(items[2]).toContain('aria-label="Lançar despesa ou receita"');
  });

  it.each(['inicio', 'financeiro', 'diario', 'avanco'] as const)(
    'marca só a tela atual (%s) com aria-current',
    (screen) => {
      const html = tabs(screen);
      expect(html.match(/aria-current="page"/g)).toHaveLength(1);
      const path = screen === 'inicio' ? `/obras/${PROJECT}` : `/obras/${PROJECT}/${screen}`;
      expect(html).toContain(`aria-current="page" href="${path}"`);
    },
  );

  it('on a view-only project, Launch stays in the bar, disabled and with no link', () => {
    const html = tabs('inicio', true);
    expect(html).not.toContain('/lancar');
    expect(html).toMatch(/<span class="barra-inferior__lancar" aria-disabled="true"/);
  });

  it('the name "Lançar" sits in its own element, also on the view-only project', () => {
    for (const readOnly of [false, true]) {
      expect(tabs('inicio', readOnly)).toMatch(
        /<span class="barra-inferior__vaga" aria-hidden="true"><\/span><span class="barra-inferior__mais" aria-hidden="true">.*?<\/span><span class="barra-inferior__rotulo">Lançar<\/span>/,
      );
    }
  });

  it('the fade behind the bar is only decoration', () => {
    expect(tabs('diario')).toContain('<div class="barra-inferior__esmaecer" aria-hidden="true">');
  });
});

describe('bar in the project layout (issue 128)', () => {
  function bar(segments: string[] | null, readOnly = false): string {
    navigation.segments = segments;
    return renderToStaticMarkup(createElement(ProjectBillingBar, { projectId: PROJECT, readOnly: readOnly }));
  }

  it.each([
    [[], `/obras/${PROJECT}`],
    [['__PAGE__'], `/obras/${PROJECT}`],
    [['financeiro'], `/obras/${PROJECT}/financeiro`],
    [['financeiro', '__PAGE__?{"mes":"2026-12"}'], `/obras/${PROJECT}/financeiro`],
    [['diario'], `/obras/${PROJECT}/diario`],
    [['avanco'], `/obras/${PROJECT}/avanco`],
    [['fotos'], `/obras/${PROJECT}`],
  ])('a aba marcada sai do endereço (%j)', (segments, path) => {
    const html = bar(segments);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toContain(`aria-current="page" href="${path}"`);
  });

  it.each([
    [['dados']],
    [['equipe']],
    [['relatorio']],
    [['lancar']],
    [['lancar', 'valor']],
    [['financeiro', '22222222-2222-4222-8222-222222222222']],
    [['diario', 'hoje']],
    [['avanco', 'etapas']],
    [['constructor']],
    [null],
  ])('não aparece fora das cinco telas (%j)', (segments) => {
    expect(bar(segments)).toBe('');
  });

  it('Launch follows the "view only" that the layout read', () => {
    expect(bar(['financeiro'], true)).toMatch(/<span class="barra-inferior__lancar" aria-disabled="true"/);
    expect(bar(['financeiro'], false)).toContain(`href="/obras/${PROJECT}/lancar"`);
  });
});

describe('the bar stays still when switching tabs (issue 128)', () => {
  const FOLDER = path.resolve(__dirname, '../../src/app/(app)/obras/[id]');

  function files(folder: string): string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? files(path.join(folder, e.name)) : [path.join(folder, e.name)],
    );
  }

  it('no project screen draws the bar: only the layout', () => {
    const withBar = files(FOLDER)
      .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('project-bar.tsx'))
      .filter((f) => /<ProjectBar|ProjectTabs|from '\.{1,2}\/project-bar'/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(FOLDER, f));
    expect(withBar).toEqual(['layout.tsx']);
  });

  it('the layout draws the bar between the screen and the Launch sheet', () => {
    const layout = readFileSync(path.join(FOLDER, 'layout.tsx'), 'utf8');
    const screen = layout.indexOf('{children}');
    const theBar = layout.indexOf('<ProjectBar');
    const sheet = layout.indexOf('{sheet}');
    expect(screen).toBeGreaterThan(-1);
    expect(theBar).toBeGreaterThan(screen);
    expect(sheet).toBeGreaterThan(theBar);
  });

  it('the five screens are direct children of that layout, with no template or layout in between', () => {
    // A template.tsx is redone on every navigation, and a tab's own layout
    // would sit between the bar and the screen: both would unmount what is below.
    for (const screen of ['', 'financeiro', 'diario', 'avanco', 'fotos']) {
      expect(readdirSync(path.join(FOLDER, screen))).toContain('page.tsx');
    }
    const extras = files(FOLDER)
      .map((f) => path.relative(FOLDER, f))
      .filter((f) => /(^|\/)(template|layout)\.tsx$/.test(f) && f !== 'layout.tsx');
    expect(extras).toEqual([]);
  });

  it("the tabs use Next's Link, which swaps only the middle of the screen", () => {
    const html = tabs('inicio');
    const nav = html.slice(html.indexOf('<nav'), html.indexOf('</nav>'));
    expect(nav.match(/<a /g)).toHaveLength(5);
    const font = readFileSync(path.join(FOLDER, 'project-bar.tsx'), 'utf8');
    expect(font).toContain("import Link from 'next/link';");
    expect(font).not.toMatch(/<a\s/);
  });
});

describe('keyboard open', () => {
  const base = { heightNoKeyboard: 800, editing: true };

  it('opens when the visible area shrinks with a text field in focus', () => {
    expect(keyboardOpen({ ...base, visibleHeight: 450 })).toBe(true);
  });

  it('does not open with a small shrink (browser bar disappearing)', () => {
    expect(keyboardOpen({ ...base, visibleHeight: 800 - KEYBOARD_SHRINK })).toBe(false);
  });

  it('does not open with no text field in focus', () => {
    expect(keyboardOpen({ ...base, editing: false, visibleHeight: 450 })).toBe(false);
  });

  it.each([
    [{ tagName: 'INPUT', type: 'text' }, true],
    [{ tagName: 'INPUT', type: 'number' }, true],
    [{ tagName: 'INPUT', type: 'email' }, true],
    [{ tagName: 'INPUT' }, true],
    [{ tagName: 'TEXTAREA' }, true],
    [{ tagName: 'DIV', isContentEditable: true }, true],
    [{ tagName: 'INPUT', type: 'checkbox' }, false],
    [{ tagName: 'INPUT', type: 'file' }, false],
    [{ tagName: 'BUTTON' }, false],
    [{ tagName: 'A' }, false],
  ])('%o abre teclado: %s', (element, expected) => {
    expect(opensKeyboard(element)).toBe(expected);
  });

  it('nothing in focus does not open the keyboard', () => {
    expect(opensKeyboard(null)).toBe(false);
  });
});
