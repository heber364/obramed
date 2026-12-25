// Obra só para consulta (#75, Pl-so-consulta): faixa embaixo do cabeçalho,
// botões de mudar desligados e telas de mudar voltando para a obra.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/require-session', () => ({ requireSession: async () => ({}) }));
vi.mock('@/infra/data', () => ({ data: () => ({}) }));

const { FaixaSoConsulta, LinkDeEditar } = await import('@/app/plans/read-only');

const OBRA = path.resolve(import.meta.dirname, '..', '..', 'src', 'app', '(app)', 'obras', '[id]');

describe('obra só para consulta', () => {
  it('a faixa diz o que acontece e leva a Meu plano', () => {
    const html = renderToStaticMarkup(createElement(FaixaSoConsulta));
    expect(html).toContain('role="status"');
    expect(html).toContain(
      'Esta obra está só para consulta no plano grátis. Você vê tudo, mas não pode mudar nada.',
    );
    expect(html).toContain('href="/plano"');
    expect(html).toContain('Ver meu plano');
  });

  it('o botão de mudar vira um botão desligado, sem link', () => {
    const desligado = renderToStaticMarkup(
      createElement(
        LinkDeEditar,
        { soConsulta: true, className: 'botao', href: '/obras/1/lancar' },
        'Lançar',
      ),
    );
    expect(desligado).toBe('<span class="botao" aria-disabled="true">Lançar</span>');

    const ligado = renderToStaticMarkup(
      createElement(
        LinkDeEditar,
        { soConsulta: false, className: 'botao', href: '/obras/1/lancar' },
        'Lançar',
      ),
    );
    expect(ligado).toBe('<a class="botao" href="/obras/1/lancar">Lançar</a>');
  });

  it('as telas que só servem para mudar voltam para a obra', () => {
    const telas = [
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
    for (const tela of telas) {
      expect(readFileSync(path.join(OBRA, tela), 'utf8'), tela).toContain(
        'await exigirObraEditavel(project.id)',
      );
    }
  });

  it('as telas da obra mostram a faixa', () => {
    const telas = [
      'page.tsx',
      'financeiro/page.tsx',
      'financeiro/[lancamentoId]/page.tsx',
      'diario/page.tsx',
      'diario/[data]/page.tsx',
      'avanco/page.tsx',
      'fotos/page.tsx',
      'dados/page.tsx',
    ];
    for (const tela of telas) {
      expect(readFileSync(path.join(OBRA, tela), 'utf8'), tela).toContain('<FaixaSoConsulta />');
    }
  });
});
