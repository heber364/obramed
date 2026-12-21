// Issue 117: o Lançar abre numa folha na própria tela. A folha é uma rota
// interceptada (@folha/(.)lancar): o voltar do Android fecha a folha e mantém a
// tela, e a rota aberta direto (link salvo, recarregar) continua sendo a página
// própria. Editar abre na mesma folha, já no valor. Com mudança, fechar
// pergunta "Descartar este lançamento?".
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  aoPedirFechar,
  aoVoltar,
  deveGuardar,
  entradasParaSair,
} from '@/app/(app)/obras/[id]/lancar/historico-da-folha';
import { textoDoDescarte, tituloDaFolha } from '@/app/(app)/obras/[id]/lancar/textos-da-folha';
import { alturaDoTeclado } from '@/app/(app)/obras/[id]/teclado-aberto';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ back: () => {}, replace: () => {} }),
  unstable_rethrow: () => {},
}));
vi.mock('@/app/(app)/obras/[id]/financeiro/acoes', () => ({
  lancar: async () => ({}),
  alterarLancamento: async () => ({}),
}));

const { FolhaDoLancar } = await import('@/app/(app)/obras/[id]/lancar/folha-do-lancar');
const { FormularioDeValor } = await import('@/app/(app)/obras/[id]/lancar/valor/formulario-valor');
const { EscolhaDeCategoria } = await import('@/app/(app)/obras/[id]/lancar/escolha-de-categoria');

const OBRA = '11111111-1111-4111-8111-111111111111';
const LANCAMENTO = '22222222-2222-4222-8222-222222222222';
const PASTA = path.resolve(import.meta.dirname, '..', '..', 'src', 'app', '(app)', 'obras', '[id]');
const ler = (...partes: string[]) => readFileSync(path.join(PASTA, ...partes), 'utf8');

const VALOR = {
  obraId: OBRA,
  tipo: 'despesa' as const,
  categoria: 'material' as const,
  rotuloDaCategoria: 'Material',
  hoje: '2026-12-20',
};

function naFolha(filho: ReturnType<typeof createElement>, alta = false): string {
  return renderToStaticMarkup(
    createElement(FolhaDoLancar, { titulo: 'Lançar', sub: 'Casa Rua das Acácias', alta }, filho),
  );
}

describe('rotas da folha', () => {
  it('a folha abre por cima da tela da obra, num espaço @folha do layout', () => {
    expect(ler('layout.tsx')).toMatch(/folha\s*\}/);
    expect(ler('layout.tsx')).toContain('{folha}');
  });

  it.each([
    ['(.)lancar', 'page.tsx'],
    ['(.)lancar', 'valor', 'page.tsx'],
    ['(.)financeiro', '[lancamentoId]', 'editar', 'page.tsx'],
  ])('a rota %s é interceptada e abre na FolhaDoLancar', (...partes) => {
    const arquivo = ler('@folha', ...partes);
    expect(arquivo).toContain('<FolhaDoLancar');
    expect(arquivo).toContain('await exigirObraEditavel(obra.id)');
  });

  it('sem folha, o espaço não mostra nada, e ir a outra tela fecha a folha', () => {
    for (const partes of [['default.tsx'], ['page.tsx'], ['[...resto]', 'page.tsx']]) {
      expect(ler('@folha', ...partes), partes.join('/')).toContain('return null');
    }
  });

  it('as páginas próprias continuam lá para link salvo e recarregar', () => {
    expect(existsSync(path.join(PASTA, 'lancar', 'page.tsx'))).toBe(true);
    expect(existsSync(path.join(PASTA, 'lancar', 'valor', 'page.tsx'))).toBe(true);
    expect(existsSync(path.join(PASTA, 'financeiro', '[lancamentoId]', 'editar', 'page.tsx'))).toBe(true);
  });

  it('salvar troca o Lançar pela tela salva (voltar não reabre a folha)', () => {
    const acoes = ler('financeiro', 'acoes.ts');
    expect(acoes).toMatch(/&lancado=\$\{lancamento\.id\}`,\s*RedirectType\.replace/);
    expect(acoes).toMatch(/\?salvo=1`, RedirectType\.replace/);
  });
});

describe('a folha', () => {
  it('é um diálogo modal com título, o nome da obra e o ✕', () => {
    const html = naFolha(createElement('p', null, 'conteúdo'));
    expect(html).toMatch(/<dialog class="folha folha--lancar" aria-labelledby="folha-do-lancar-titulo"/);
    expect(html).toContain('<h2 id="folha-do-lancar-titulo" class="folha__titulo" tabindex="-1">Lançar</h2>');
    expect(html).toContain('Casa Rua das Acácias');
    expect(html).toContain('aria-label="Fechar"');
    expect(html).toContain('<p>conteúdo</p>');
  });

  it('o passo do valor usa a folha alta', () => {
    expect(naFolha(createElement('p'), true)).toContain('class="folha folha--lancar folha--alta"');
  });

  it('traz o aviso de descarte com os textos aprovados', () => {
    const html = naFolha(createElement('p'));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('Descartar este lançamento?');
    expect(html).toContain('Continuar lançando');
    expect(html).toMatch(/class="botao botao--perigo"[^>]*>Descartar</);
  });

  it('dentro da folha, o valor não tem o cabeçalho da página e o trocar não empilha histórico', () => {
    const html = naFolha(createElement(FormularioDeValor, VALOR), true);
    expect(html).not.toContain('cabecalho-tela');
    expect(html).toContain(
      `<a aria-label="Trocar a categoria Material" href="/obras/${OBRA}/lancar">trocar</a>`,
    );
    expect(html).toContain('Digite o valor');
  });

  it('na folha, só o meio rola e o Salvar fica num rodapé fora da rolagem (teclado do valor inteiro)', () => {
    const html = naFolha(createElement(FormularioDeValor, VALOR), true);
    const formulario = html.slice(html.indexOf('<form'), html.indexOf('</form>'));
    expect(formulario).toMatch(/^<form[^>]*class="folha__formulario"/);
    const rolagem = formulario.indexOf('<div class="folha__rolagem pilha">');
    const teclado = formulario.indexOf('class="teclado-valor"');
    const rodape = formulario.indexOf('<div class="barra-acoes">');
    expect(rolagem).toBeGreaterThan(-1);
    expect(teclado).toBeGreaterThan(rolagem);
    expect(rodape).toBeGreaterThan(teclado);
    // O rodapé é irmão da rolagem, não fica dentro dela.
    const dentroDaRolagem = formulario.slice(rolagem, rodape);
    const abertos = (dentroDaRolagem.match(/<div/g) ?? []).length;
    const fechados = (dentroDaRolagem.match(/<\/div>/g) ?? []).length;
    expect(abertos).toBe(fechados);
  });

  it('na página própria, o valor tem o cabeçalho e o trocar é link comum', () => {
    const html = renderToStaticMarkup(createElement(FormularioDeValor, VALOR));
    expect(html).toContain('cabecalho-tela');
    expect(html).toContain(
      `<a href="/obras/${OBRA}/lancar" aria-label="Trocar a categoria Material">trocar</a>`,
    );
  });

  it('a edição abre já no valor, preenchida', () => {
    const html = naFolha(
      createElement(FormularioDeValor, {
        ...VALOR,
        edicao: {
          id: LANCAMENTO,
          valorCentavos: 148000,
          data: '2026-12-16',
          descricao: '40 sacos de cimento',
          tipo: 'despesa',
          categoria: 'material',
        },
      }),
      true,
    );
    expect(html).toContain('1.480,00');
    expect(html).toContain('value="40 sacos de cimento"');
    expect(html).toContain(`name="id" value="${LANCAMENTO}"`);
    expect(html).toContain('Salvar alteração');
    expect(html).toContain(`/lancar?editar=${LANCAMENTO}&amp;tipo=despesa`);
  });

  it('a categoria leva ao valor na folha e na página própria', () => {
    const destino = `/obras/${OBRA}/lancar/valor`;
    const naPagina = renderToStaticMarkup(
      createElement(EscolhaDeCategoria, { destino, tipoInicial: 'despesa' }),
    );
    expect(naPagina).toContain(
      `<a class="categoria-botao" href="${destino}?tipo=despesa&amp;categoria=material">`,
    );
    expect(naFolha(createElement(EscolhaDeCategoria, { destino, tipoInicial: 'despesa' }))).toContain(
      `href="${destino}?tipo=despesa&amp;categoria=material"`,
    );
  });
});

describe('histórico da folha', () => {
  const base = { guardada: false, saindo: false, salvando: false };

  it('sem mudança, fechar sai direto; com mudança, pergunta', () => {
    expect(aoPedirFechar(false)).toBe('sair');
    expect(aoPedirFechar(true)).toBe('perguntar');
  });

  it('sair volta uma entrada, ou duas com a entrada guardada', () => {
    expect(entradasParaSair({ guardada: false })).toBe(1);
    expect(entradasParaSair({ guardada: true })).toBe(2);
  });

  it('guarda a entrada a mais uma vez, só com mudança', () => {
    expect(deveGuardar({ ...base, suja: true, perguntando: false })).toBe(true);
    expect(deveGuardar({ ...base, suja: false, perguntando: false })).toBe(false);
    expect(deveGuardar({ ...base, guardada: true, suja: true, perguntando: false })).toBe(false);
    expect(deveGuardar({ ...base, suja: true, perguntando: true })).toBe(false);
    expect(deveGuardar({ ...base, salvando: true, suja: true, perguntando: false })).toBe(false);
    expect(deveGuardar({ ...base, saindo: true, suja: true, perguntando: false })).toBe(false);
  });

  it('o voltar com a entrada guardada pergunta em vez de fechar', () => {
    expect(aoVoltar({ ...base, guardada: true })).toBe('perguntar');
    expect(aoVoltar(base)).toBe('ignorar');
    expect(aoVoltar({ ...base, guardada: true, saindo: true })).toBe('ignorar');
    expect(aoVoltar({ ...base, guardada: true, salvando: true })).toBe('ignorar');
  });
});

describe('textos da folha', () => {
  it('o aviso diz o valor que ainda não foi salvo', () => {
    expect(textoDoDescarte({ tipo: 'despesa', centavos: 148000, editando: false })).toBe(
      'A despesa de R$ 1.480,00 ainda não foi salva. Se descartar, ela não entra na obra.',
    );
    expect(textoDoDescarte({ tipo: 'receita', centavos: 0, editando: false })).toBe(
      'A receita ainda não foi salva. Se descartar, ela não entra na obra.',
    );
    expect(textoDoDescarte({ tipo: 'despesa', centavos: 500, editando: true })).toBe(
      'A alteração nesta despesa ainda não foi salva. Se descartar, ela continua como estava.',
    );
  });

  it('o título acompanha o passo', () => {
    expect(tituloDaFolha('categoria')).toBe('Lançar');
    expect(tituloDaFolha('valor')).toBe('Lançar');
    expect(tituloDaFolha('trocar')).toBe('Trocar categoria');
    expect(tituloDaFolha('editar', 'receita')).toBe('Editar receita');
  });
});

describe('teclado do celular sobre a folha', () => {
  it('a folha sobe o quanto o teclado cobre do fim da tela', () => {
    expect(alturaDoTeclado({ alturaDaJanela: 844, alturaVisivel: 508, deslocamento: 0 })).toBe(336);
    expect(alturaDoTeclado({ alturaDaJanela: 844, alturaVisivel: 508, deslocamento: 100 })).toBe(236);
    expect(alturaDoTeclado({ alturaDaJanela: 844, alturaVisivel: 900, deslocamento: 0 })).toBe(0);
  });

  it('a folha alta não rola inteira: o meio rola e o rodapé fica fixo, com a área segura', () => {
    const css = readFileSync(path.resolve(PASTA, '..', '..', '..', 'componentes.css'), 'utf8');
    const regra = (seletor: string) => {
      const inicio = css.indexOf(`\n${seletor} {\n`);
      if (inicio < 0) throw new Error(`regra ${seletor} não existe`);
      return css.slice(inicio, css.indexOf('}', inicio));
    };
    expect(regra('.folha--alta')).toContain('overflow: hidden;');
    expect(regra('.folha--alta[open]')).toContain('display: flex;');
    expect(regra('.folha__rolagem')).toContain('overflow-y: auto;');
    expect(regra('.folha__rolagem')).toContain('min-height: 0;');
    expect(regra('.folha__formulario > .barra-acoes')).toContain('position: static;');
    // O rodapé é a .barra-acoes, que já soma a área segura embaixo.
    expect(regra('.barra-acoes')).toContain('env(safe-area-inset-bottom)');
  });

  it('o título da folha recebe o foco sem a moldura do anel de foco', () => {
    const css = readFileSync(path.resolve(PASTA, '..', '..', '..', 'componentes.css'), 'utf8');
    expect(css).toMatch(/\.folha__titulo\[tabindex='-1'\]:focus \{\s*outline: none;/);
    expect(naFolha(createElement('p'))).toContain('class="folha__titulo" tabindex="-1"');
  });

  it('a folha usa a altura do teclado no CSS', () => {
    const css = readFileSync(path.resolve(PASTA, '..', '..', '..', 'componentes.css'), 'utf8');
    const regra = css.slice(
      css.indexOf('\n.folha--lancar {'),
      css.indexOf('}', css.indexOf('\n.folha--lancar {')),
    );
    expect(regra).toContain('bottom: var(--teclado-altura, 0px);');
    expect(css).toMatch(/\.folha \{[^}]*border-radius: var\(--raio-flutuante\) var\(--raio-flutuante\) 0 0;/);
  });
});
