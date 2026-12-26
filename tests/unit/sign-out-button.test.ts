// "Sign out" button (issue 62): it must be a form that sends a POST to the
// signOut() Server Action, never a link (GET), and the button must be big
// enough for a finger.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/actions', () => ({ signOut: async () => {} }));

const { SignOutOfAccount: SignOutOfAccount } = await import('@/app/(app)/sign-out-button');

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');

describe('Sign out button (issue 62)', () => {
  it('is a form with a submit button, not a link', () => {
    const html = renderToStaticMarkup(createElement(SignOutOfAccount));
    expect(html).toMatch(/^<form[^>]*>/);
    expect(html).not.toContain('<a ');
    expect(html).toMatch(/<button type="submit" class="botao botao--secundario"[^>]*>/);
    expect(html).toContain('Sair da conta');
  });

  it('in the header it becomes the text "Sair", also through a form', () => {
    const html = renderToStaticMarkup(createElement(SignOutOfAccount, { format: 'cabecalho' }));
    expect(html).toMatch(/^<form[^>]*>/);
    expect(html).toMatch(/<button type="submit" class="cabecalho-tela__link"[^>]*>Sair<\/button>/);
  });

  it('appears in Project data and on the New project screen', () => {
    const payload = readFileSync(path.join(APP, '(app)', 'obras', '[id]', 'dados', 'page.tsx'), 'utf8');
    const newProject = readFileSync(path.join(APP, '(app)', 'obras', 'project-form.tsx'), 'utf8');
    expect(payload).toContain('<SignOutOfAccount />');
    expect(newProject).toContain('<SignOutOfAccount format="cabecalho" />');
  });
});
