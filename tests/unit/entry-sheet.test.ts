// Issue 117: Launch opens in a sheet on the screen itself. The sheet is an
// intercepted route (@folha/(.)lancar): Android's back closes the sheet and keeps the
// screen, and the route opened directly (saved link, reload) is still the page
// itself. Edit opens in the same sheet, already on the value. With changes, closing
// asks "Discard this entry?".
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { onAskClose, onBack, shouldSave, inputsToLeave } from '@/app/(app)/obras/[id]/lancar/sheet-history';
import { discardText, sheetTitle } from '@/app/(app)/obras/[id]/lancar/sheet-format';
import { keyboardHeight } from '@/app/(app)/obras/[id]/keyboard-open';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ back: () => {}, replace: () => {} }),
  unstable_rethrow: () => {},
}));
vi.mock('@/app/(app)/obras/[id]/financeiro/actions', () => ({
  post: async () => ({}),
  changeEntry: async () => ({}),
}));

const { PostSheet: PostSheet } = await import('@/app/(app)/obras/[id]/lancar/entry-sheet');
const { AmountForm: AmountFormView } = await import('@/app/(app)/obras/[id]/lancar/valor/amount-form');
const { CategoryChoice: CategoryChoice } = await import('@/app/(app)/obras/[id]/lancar/category-picker');

const PROJECT = '11111111-1111-4111-8111-111111111111';
const ENTRY = '22222222-2222-4222-8222-222222222222';
const FOLDER = path.resolve(import.meta.dirname, '..', '..', 'src', 'app', '(app)', 'obras', '[id]');
const readValue = (...parts: string[]) => readFileSync(path.join(FOLDER, ...parts), 'utf8');

const AMOUNT = {
  projectId: PROJECT,
  type: 'despesa' as const,
  category: 'material' as const,
  categoryLabel: 'Material',
  today: '2026-12-20',
};

function inSheet(child: ReturnType<typeof createElement>, high = false): string {
  return renderToStaticMarkup(
    createElement(PostSheet, { title: 'Lançar', sub: 'Casa Rua das Acácias', high: high }, child),
  );
}

describe('sheet routes', () => {
  it('the sheet opens over the project screen, in an @folha slot of the layout', () => {
    expect(readValue('layout.tsx')).toMatch(/folha:\s*sheet/);
    expect(readValue('layout.tsx')).toContain('{sheet}');
  });

  it.each([
    ['(.)lancar', 'page.tsx'],
    ['(.)lancar', 'valor', 'page.tsx'],
    ['(.)financeiro', '[lancamentoId]', 'editar', 'page.tsx'],
  ])('a rota %s é interceptada e abre na FolhaDoLancar', (...parts) => {
    const file = readValue('@folha', ...parts);
    expect(file).toContain('<PostSheet');
    expect(file).toContain('await requireEditableProject(project.id)');
  });

  it('without a sheet, the slot shows nothing, and going to another screen closes the sheet', () => {
    for (const parts of [['default.tsx'], ['page.tsx'], ['[...resto]', 'page.tsx']]) {
      expect(readValue('@folha', ...parts), parts.join('/')).toContain('return null');
    }
  });

  it('the own pages are still there for saved link and reload', () => {
    expect(existsSync(path.join(FOLDER, 'lancar', 'page.tsx'))).toBe(true);
    expect(existsSync(path.join(FOLDER, 'lancar', 'valor', 'page.tsx'))).toBe(true);
    expect(existsSync(path.join(FOLDER, 'financeiro', '[lancamentoId]', 'editar', 'page.tsx'))).toBe(true);
  });

  it('saving swaps Launch for the saved screen (back does not reopen the sheet)', () => {
    const actions = readValue('financeiro', 'actions.ts');
    expect(actions).toMatch(/&lancado=\$\{entry\.id\}`,\s*RedirectType\.replace/);
    expect(actions).toMatch(/\?salvo=1`, RedirectType\.replace/);
  });
});

describe('the sheet', () => {
  it('is a modal dialog with a title, the project name and the ✕', () => {
    const html = inSheet(createElement('p', null, 'conteúdo'));
    expect(html).toMatch(/<dialog class="folha folha--lancar" aria-labelledby="folha-do-lancar-titulo"/);
    expect(html).toContain('<h2 id="folha-do-lancar-titulo" class="folha__titulo" tabindex="-1">Lançar</h2>');
    expect(html).toContain('Casa Rua das Acácias');
    expect(html).toContain('aria-label="Fechar"');
    expect(html).toContain('<p>conteúdo</p>');
  });

  it('the value step uses the tall sheet', () => {
    expect(inSheet(createElement('p'), true)).toContain('class="folha folha--lancar folha--alta"');
  });

  it('brings the discard notice with the approved texts', () => {
    const html = inSheet(createElement('p'));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('Descartar este lançamento?');
    expect(html).toContain('Continuar lançando');
    expect(html).toMatch(/class="botao botao--perigo"[^>]*>Descartar</);
  });

  it('inside the sheet, the value has no page header and switching does not stack history', () => {
    const html = inSheet(createElement(AmountFormView, AMOUNT), true);
    expect(html).not.toContain('cabecalho-tela');
    expect(html).toContain(
      `<a aria-label="Trocar a categoria Material" href="/obras/${PROJECT}/lancar">trocar</a>`,
    );
    expect(html).toContain('Digite o valor');
  });

  it('in the sheet, only the middle scrolls and Save stays in a footer outside the scroll (whole-value keyboard)', () => {
    const html = inSheet(createElement(AmountFormView, AMOUNT), true);
    const formElement = html.slice(html.indexOf('<form'), html.indexOf('</form>'));
    expect(formElement).toMatch(/^<form[^>]*class="folha__formulario"/);
    const scroll = formElement.indexOf('<div class="folha__rolagem pilha">');
    const keyboard = formElement.indexOf('class="teclado-valor"');
    const footer = formElement.indexOf('<div class="barra-acoes">');
    expect(scroll).toBeGreaterThan(-1);
    expect(keyboard).toBeGreaterThan(scroll);
    expect(footer).toBeGreaterThan(keyboard);
    // The footer is a sibling of the scroll, not inside it.
    const insideScroll = formElement.slice(scroll, footer);
    const opened = (insideScroll.match(/<div/g) ?? []).length;
    const closed = (insideScroll.match(/<\/div>/g) ?? []).length;
    expect(opened).toBe(closed);
  });

  it('on the own page, the value has the header and switching is a regular link', () => {
    const html = renderToStaticMarkup(createElement(AmountFormView, AMOUNT));
    expect(html).toContain('cabecalho-tela');
    expect(html).toContain(
      `<a href="/obras/${PROJECT}/lancar" aria-label="Trocar a categoria Material">trocar</a>`,
    );
  });

  it('editing opens already on the value, filled in', () => {
    const html = inSheet(
      createElement(AmountFormView, {
        ...AMOUNT,
        edit: {
          id: ENTRY,
          amountCents: 148000,
          date: '2026-12-16',
          description: '40 sacos de cimento',
          type: 'despesa',
          category: 'material',
        },
      }),
      true,
    );
    expect(html).toContain('1.480,00');
    expect(html).toContain('value="40 sacos de cimento"');
    expect(html).toContain(`name="id" value="${ENTRY}"`);
    expect(html).toContain('Salvar alteração');
    expect(html).toContain(`/lancar?editar=${ENTRY}&amp;tipo=despesa`);
  });

  it('the category leads to the value in the sheet and on the own page', () => {
    const destination = `/obras/${PROJECT}/lancar/valor`;
    const onPage = renderToStaticMarkup(
      createElement(CategoryChoice, { destination: destination, initialType: 'despesa' }),
    );
    expect(onPage).toContain(
      `<a class="categoria-botao" href="${destination}?tipo=despesa&amp;categoria=material">`,
    );
    expect(
      inSheet(createElement(CategoryChoice, { destination: destination, initialType: 'despesa' })),
    ).toContain(`href="${destination}?tipo=despesa&amp;categoria=material"`);
  });
});

describe('sheet history', () => {
  const base = { saved: false, leaving: false, saving: false };

  it('with no change, closing leaves directly; with change, it asks', () => {
    expect(onAskClose(false)).toBe('sair');
    expect(onAskClose(true)).toBe('perguntar');
  });

  it('leaving goes back one entry, or two with the kept entry', () => {
    expect(inputsToLeave({ saved: false })).toBe(1);
    expect(inputsToLeave({ saved: true })).toBe(2);
  });

  it('keeps the entry one more time, only with a change', () => {
    expect(shouldSave({ ...base, dirty: true, asking: false })).toBe(true);
    expect(shouldSave({ ...base, dirty: false, asking: false })).toBe(false);
    expect(shouldSave({ ...base, saved: true, dirty: true, asking: false })).toBe(false);
    expect(shouldSave({ ...base, dirty: true, asking: true })).toBe(false);
    expect(shouldSave({ ...base, saving: true, dirty: true, asking: false })).toBe(false);
    expect(shouldSave({ ...base, leaving: true, dirty: true, asking: false })).toBe(false);
  });

  it('back with the kept entry asks instead of closing', () => {
    expect(onBack({ ...base, saved: true })).toBe('perguntar');
    expect(onBack(base)).toBe('ignorar');
    expect(onBack({ ...base, saved: true, leaving: true })).toBe('ignorar');
    expect(onBack({ ...base, saved: true, saving: true })).toBe('ignorar');
  });
});

describe('sheet texts', () => {
  it('the notice says the value that was not saved yet', () => {
    expect(discardText({ type: 'despesa', cents: 148000, editing: false })).toBe(
      'A despesa de R$ 1.480,00 ainda não foi salva. Se descartar, ela não entra na obra.',
    );
    expect(discardText({ type: 'receita', cents: 0, editing: false })).toBe(
      'A receita ainda não foi salva. Se descartar, ela não entra na obra.',
    );
    expect(discardText({ type: 'despesa', cents: 500, editing: true })).toBe(
      'A alteração nesta despesa ainda não foi salva. Se descartar, ela continua como estava.',
    );
  });

  it('the title follows the step', () => {
    expect(sheetTitle('categoria')).toBe('Lançar');
    expect(sheetTitle('valor')).toBe('Lançar');
    expect(sheetTitle('trocar')).toBe('Trocar categoria');
    expect(sheetTitle('editar', 'receita')).toBe('Editar receita');
  });
});

describe('phone keyboard over the sheet', () => {
  it('the sheet rises as much as the keyboard covers the end of the screen', () => {
    expect(keyboardHeight({ windowHeight: 844, visibleHeight: 508, offset: 0 })).toBe(336);
    expect(keyboardHeight({ windowHeight: 844, visibleHeight: 508, offset: 100 })).toBe(236);
    expect(keyboardHeight({ windowHeight: 844, visibleHeight: 900, offset: 0 })).toBe(0);
  });

  it('the tall sheet does not scroll whole: the middle scrolls and the footer stays fixed, with the safe area', () => {
    const css = readFileSync(path.resolve(FOLDER, '..', '..', '..', 'components.css'), 'utf8');
    const rule = (selector: string) => {
      const start = css.indexOf(`\n${selector} {\n`);
      if (start < 0) throw new Error(`regra ${selector} não existe`);
      return css.slice(start, css.indexOf('}', start));
    };
    expect(rule('.folha--alta')).toContain('overflow: hidden;');
    expect(rule('.folha--alta[open]')).toContain('display: flex;');
    expect(rule('.folha__rolagem')).toContain('overflow-y: auto;');
    expect(rule('.folha__rolagem')).toContain('min-height: 0;');
    expect(rule('.folha__formulario > .barra-acoes')).toContain('position: static;');
    // The footer is the .barra-acoes, which already adds the safe area at the bottom.
    expect(rule('.barra-acoes')).toContain('env(safe-area-inset-bottom)');
  });

  it('the sheet title gets focus without the focus ring frame', () => {
    const css = readFileSync(path.resolve(FOLDER, '..', '..', '..', 'components.css'), 'utf8');
    expect(css).toMatch(/\.folha__titulo\[tabindex='-1'\]:focus \{\s*outline: none;/);
    expect(inSheet(createElement('p'))).toContain('class="folha__titulo" tabindex="-1"');
  });

  it('the sheet uses the keyboard height in CSS', () => {
    const css = readFileSync(path.resolve(FOLDER, '..', '..', '..', 'components.css'), 'utf8');
    const rule = css.slice(
      css.indexOf('\n.folha--lancar {'),
      css.indexOf('}', css.indexOf('\n.folha--lancar {')),
    );
    expect(rule).toContain('bottom: var(--teclado-altura, 0px);');
    expect(css).toMatch(/\.folha \{[^}]*border-radius: var\(--raio-flutuante\) var\(--raio-flutuante\) 0 0;/);
  });
});
