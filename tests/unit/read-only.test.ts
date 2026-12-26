// View-only project (issue 75, Pl-so-consulta): strip below the header,
// disabled change buttons and change screens going back to the project.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/require-session', () => ({ requireSession: async () => ({}) }));
vi.mock('@/infra/data', () => ({ data: () => ({}) }));

const { ReadOnlyBanner: ReadOnlyBanner, EditLink: EditLink } = await import('@/app/plans/read-only');

const PROJECT = path.resolve(import.meta.dirname, '..', '..', 'src', 'app', '(app)', 'obras', '[id]');

describe('view-only project', () => {
  it('the strip says what happens and leads to My plan', () => {
    const html = renderToStaticMarkup(createElement(ReadOnlyBanner));
    expect(html).toContain('role="status"');
    expect(html).toContain(
      'Esta obra está só para consulta no plano grátis. Você vê tudo, mas não pode mudar nada.',
    );
    expect(html).toContain('href="/plano"');
    expect(html).toContain('Ver meu plano');
  });

  it('the change button becomes a disabled button, with no link', () => {
    const off = renderToStaticMarkup(
      createElement(EditLink, { readOnly: true, className: 'botao', href: '/obras/1/lancar' }, 'Lançar'),
    );
    expect(off).toBe('<span class="botao" aria-disabled="true">Lançar</span>');

    const enabled = renderToStaticMarkup(
      createElement(EditLink, { readOnly: false, className: 'botao', href: '/obras/1/lancar' }, 'Lançar'),
    );
    expect(enabled).toBe('<a class="botao" href="/obras/1/lancar">Lançar</a>');
  });

  it('the screens that only exist to change go back to the project', () => {
    const screens = [
      'lancar/page.tsx',
      'lancar/valor/page.tsx',
      'diario/hoje/page.tsx',
      'diario/[data]/editar/page.tsx',
      'dados/editar/page.tsx',
      'financeiro/[lancamentoId]/editar/page.tsx',
      '@folha/(.)lancar/page.tsx',
      '@folha/(.)lancar/valor/page.tsx',
      '@folha/(.)financeiro/[lancamentoId]/editar/page.tsx',
      'avanco/modelo/page.tsx',
    ];
    for (const screen of screens) {
      expect(readFileSync(path.join(PROJECT, screen), 'utf8'), screen).toContain(
        'await requireEditableProject(project.id)',
      );
    }
  });

  it('the project screens show the strip', () => {
    const screens = [
      'page.tsx',
      'financeiro/page.tsx',
      'financeiro/[lancamentoId]/page.tsx',
      'diario/page.tsx',
      'diario/[data]/page.tsx',
      'avanco/page.tsx',
      'fotos/page.tsx',
      'dados/page.tsx',
    ];
    for (const screen of screens) {
      expect(readFileSync(path.join(PROJECT, screen), 'utf8'), screen).toContain('<ReadOnlyBanner />');
    }
  });
});
