// Telas dos planos (#75): textos do convite do Pro, aviso de fotos acabando,
// e o selo e o convite como o design pediu.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConviteDoPro } from '@/app/plans/pro-invite';
import { SeloPro } from '@/app/plans/pro-badge';
import {
  avisoDeFotosQueFaltam,
  botaoDoConvite,
  CONVITES,
  fotosQueFaltamParaAvisar,
  vagasDeFotos,
} from '@/app/plans/helpers';
import { PHOTOS_PER_PROJECT_ON_FREE, ACTIVE_PROJECTS_ON_FREE } from '@/domain/rules/plans';

describe('convite do Pro', () => {
  it('oferece o teste enquanto a empresa não usou; depois, assinar', () => {
    expect(botaoDoConvite(false)).toBe('Testar o Pro por 14 dias');
    expect(botaoDoConvite(true)).toBe('Assinar o Pro');
  });

  it('usa os números do domínio nos textos do limite', () => {
    expect(CONVITES.obras.titulo).toBe(`Você já tem ${ACTIVE_PROJECTS_ON_FREE} obras ativas`);
    expect(CONVITES.fotos.titulo).toBe(`Esta obra chegou a ${PHOTOS_PER_PROJECT_ON_FREE} fotos`);
  });

  it('mostra o selo PRO, o botão de testar e o secundário que foi pedido', () => {
    const html = renderToStaticMarkup(
      createElement(ConviteDoPro, {
        motivo: 'obras',
        testeUsado: false,
        podeAssinar: true,
        secundario: { rotulo: 'Arquivar uma obra', href: '/obras' },
        onFechar: () => {},
      }),
    );
    expect(html).toContain('class="selo-pro"');
    expect(html).toContain('Você já tem 3 obras ativas');
    expect(html).toContain('href="/plano"');
    expect(html).toContain('Testar o Pro por 14 dias');
    expect(html).toContain('Arquivar uma obra');
  });

  it('sem secundário, o botão de baixo é "Agora não"', () => {
    const html = renderToStaticMarkup(
      createElement(ConviteDoPro, {
        motivo: 'fotos',
        testeUsado: true,
        podeAssinar: true,
        onFechar: () => {},
      }),
    );
    expect(html).toContain('Assinar o Pro');
    expect(html).toContain('Agora não');
  });

  it('quem não pode assinar vê o texto de pedir ao responsável, sem botões', () => {
    const html = renderToStaticMarkup(
      createElement(ConviteDoPro, {
        motivo: 'pesos',
        testeUsado: false,
        podeAssinar: false,
        onFechar: () => {},
      }),
    );
    expect(html).toContain('Para usar esta função, peça ao responsável pela conta para assinar o Pro.');
    expect(html).not.toContain('href="/plano"');
    expect(html).not.toContain('Agora não');
  });

  it('o selo é só o texto PRO, com nome para leitor de tela', () => {
    expect(renderToStaticMarkup(createElement(SeloPro))).toBe(
      '<span class="selo-pro" aria-label="do plano Pro">PRO</span>',
    );
  });
});

describe('fotos no Grátis', () => {
  it('conta as vagas tirando as guardadas e as que estão subindo', () => {
    expect(vagasDeFotos(30, 25, 3)).toBe(2);
    expect(vagasDeFotos(30, 29, 3)).toBe(0);
    expect(vagasDeFotos(null, 500, 3)).toBeNull();
  });

  it('avisa a partir de 5 fotos para o limite e para de avisar no limite', () => {
    expect(fotosQueFaltamParaAvisar(30, 24)).toBeNull();
    expect(fotosQueFaltamParaAvisar(30, 25)).toBe(5);
    expect(fotosQueFaltamParaAvisar(30, 29)).toBe(1);
    expect(fotosQueFaltamParaAvisar(30, 30)).toBeNull();
    expect(fotosQueFaltamParaAvisar(null, 29)).toBeNull();
  });

  it('o aviso fala no singular quando falta uma', () => {
    expect(avisoDeFotosQueFaltam(5)).toBe('Faltam 5 fotos nesta obra no plano grátis.');
    expect(avisoDeFotosQueFaltam(1)).toBe('Falta 1 foto nesta obra no plano grátis.');
  });
});
