// Tela Meu plano (#76): o corpo mostra a situação, o uso e o botão certo, e
// quem não é dono vê o aviso no lugar do botão.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CorpoDoMeuPlano } from '@/app/(app)/plano/meu-plano';
import { caminhoDaAcao } from '@/app/planos/textos';
import type { Assinatura } from '@/dominio/entidades';
import { AVISO_PARA_QUEM_NAO_E_DONO, meuPlano } from '@/dominio/regras/meu-plano';

const AGORA = new Date('2026-12-18T18:00:00Z');
const MB = 1024 * 1024;
const uso = { obrasAtivas: 2, espacoUsado: 120 * MB };
const gratis: Assinatura = { plano: 'free', situacao: null, testeAte: null, pagoAte: null };
const emTeste: Assinatura = {
  plano: 'pro',
  situacao: 'teste',
  testeAte: new Date('2026-12-25T12:00:00Z'),
  pagoAte: null,
};

function tela(assinatura: Assinatura, papel: 'dono' | 'admin' | 'membro') {
  return renderToStaticMarkup(
    createElement(CorpoDoMeuPlano, { plano: meuPlano(assinatura, uso, papel, AGORA) }),
  );
}

describe('tela Meu plano', () => {
  it('cada botão leva à tela da sua ação', () => {
    expect(caminhoDaAcao('testar')).toBe('/plano/testar');
    expect(caminhoDaAcao('cancelar-teste')).toBe('/plano/cancelar-teste');
  });

  it('no grátis, sem selo, com o uso e o botão de testar para o dono', () => {
    const html = tela(gratis, 'dono');
    expect(html).not.toContain('selo-pro');
    expect(html).toContain('Você está no plano grátis.');
    expect(html).toContain('2 de 3');
    expect(html).toContain('href="/plano/testar"');
    expect(html).not.toContain('meu-plano__acao--perigo');
  });

  it('em teste, mostra o selo e a etiqueta, e cancelar fica na área de perigo', () => {
    const html = tela(emTeste, 'dono');
    expect(html).toContain('class="selo-pro"');
    expect(html).toContain('etiqueta--alerta');
    expect(html).toContain('Em teste');
    expect(html).toContain('meu-plano__acao--perigo');
    expect(html).toContain('href="/plano/cancelar-teste"');
  });

  it('quem não é dono vê o aviso e nenhum botão de mudar o plano', () => {
    for (const papel of ['admin', 'membro'] as const) {
      const html = tela(emTeste, papel);
      expect(html).toContain(AVISO_PARA_QUEM_NAO_E_DONO);
      expect(html).not.toContain('href="/plano/');
    }
  });

  it('a barra de espaço vai de 0 a 100%', () => {
    const html = tela(gratis, 'dono');
    expect(html).toMatch(/progresso__barra" style="width:\d+(\.\d+)?%"/);
  });
});
