// Botão "Sair da conta" (#62): tem que ser um formulário que manda POST para a
// Server Action sair(), nunca um link (GET), e o botão tem que ser grande o
// bastante para o dedo.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/actions', () => ({ signOut: async () => {} }));

const { SairDaConta } = await import('@/app/(app)/sign-out-button');

const APP = path.resolve(import.meta.dirname, '..', '..', 'src', 'app');

describe('botão Sair da conta (#62)', () => {
  it('é um formulário com botão de enviar, não um link', () => {
    const html = renderToStaticMarkup(createElement(SairDaConta));
    expect(html).toMatch(/^<form[^>]*>/);
    expect(html).not.toContain('<a ');
    expect(html).toMatch(/<button type="submit" class="botao botao--secundario"[^>]*>/);
    expect(html).toContain('Sair da conta');
  });

  it('no cabeçalho vira o texto "Sair", também por formulário', () => {
    const html = renderToStaticMarkup(createElement(SairDaConta, { formato: 'cabecalho' }));
    expect(html).toMatch(/^<form[^>]*>/);
    expect(html).toMatch(/<button type="submit" class="cabecalho-tela__link"[^>]*>Sair<\/button>/);
  });

  it('aparece em Dados da obra e na tela Nova obra', () => {
    const dados = readFileSync(path.join(APP, '(app)', 'obras', '[id]', 'dados', 'page.tsx'), 'utf8');
    const novaObra = readFileSync(path.join(APP, '(app)', 'obras', 'project-form.tsx'), 'utf8');
    expect(dados).toContain('<SairDaConta />');
    expect(novaObra).toContain('<SairDaConta formato="cabecalho" />');
  });
});
