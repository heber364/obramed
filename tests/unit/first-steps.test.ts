// Primeiros passos (#77): cada passo marca sozinho a partir dos dados da
// empresa, e a lista só mostra o que é da empresa da sessão.
import { randomUUID } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { lerPrimeirosPassos, resumirPassos } from '@/domain/rules/first-steps';
import { criarDadosEmMemoria } from '@/infra/memory/memory-data';
import { rotasDosPassos } from '@/app/(app)/primeiros-passos/routes';
import { firstSteps } from '@/i18n/pt-BR/first-steps';

vi.mock('@/app/(app)/primeiros-passos/actions', () => ({
  fecharPrimeirosPassos: async () => {},
  reabrirPrimeirosPassos: async () => {},
}));

const { ListaDePrimeirosPassos } = await import('@/app/(app)/primeiros-passos/list');

const OBRA = '11111111-1111-4111-8111-111111111111';

async function criarEmpresa(d: ReturnType<typeof criarDadosEmMemoria>) {
  const usuarioId = randomUUID();
  const empresaId = randomUUID();
  await d.criarConta({
    usuarioId,
    empresaId,
    email: `${usuarioId}@teste.invalid`,
    nome: 'Pessoa de Teste',
    senhaHash: 'hash-de-teste',
    nomeEmpresa: 'Empresa Teste',
  });
  return { usuarioId, empresaId };
}

describe('ler os primeiros passos', () => {
  it('conta sem obra: nada feito, o próximo é criar a obra', async () => {
    const d = criarDadosEmMemoria();
    const a = await criarEmpresa(d);
    const p = await d.naEmpresa(a, (r) => lerPrimeirosPassos(r));
    expect(p).toEqual({
      feitos: { obra: false, dia: false, foto: false, link: false },
      quantos: 0,
      proximo: 'obra',
    });
  });

  it('cada ação marca o seu passo, e a empresa B não vê os da A', async () => {
    const d = criarDadosEmMemoria();
    const a = await criarEmpresa(d);
    const b = await criarEmpresa(d);
    const obra = await d.naEmpresa(a, (r) => r.obras.criar({ nome: 'Casa Teste' }));
    expect((await d.naEmpresa(a, (r) => lerPrimeirosPassos(r))).proximo).toBe('dia');

    await d.naEmpresa(a, (r) =>
      r.diario.criar({ obraId: obra.id, data: '2026-12-16', clima: 'sol', equipe: 2, servicos: 'Fundação' }),
    );
    await d.naEmpresa(a, (r) =>
      r.arquivos.criar({
        obraId: obra.id,
        chave: `f/${randomUUID()}`,
        chaveMiniatura: `m/${randomUUID()}`,
        tipo: 'image/jpeg',
        tipoMiniatura: 'image/jpeg',
        tamanho: 100,
        tamanhoMiniatura: 50,
        largura: 24,
        altura: 16,
        dataDoDiario: '2026-12-16',
      }),
    );
    let p = await d.naEmpresa(a, (r) => lerPrimeirosPassos(r));
    expect(p.feitos).toEqual({ obra: true, dia: true, foto: true, link: false });
    expect(p.proximo).toBe('link');

    await d.naEmpresa(a, (r) =>
      r.linksDoDono.gerar(obra.id, new Uint8Array(32).fill(7), new Date(Date.now() + 86_400_000)),
    );
    p = await d.naEmpresa(a, (r) => lerPrimeirosPassos(r));
    expect(p).toMatchObject({ quantos: 4, proximo: null });

    const deB = await d.naEmpresa(b, (r) => lerPrimeirosPassos(r));
    expect(deB.quantos).toBe(0);
  });

  it('resumo: conta os feitos e acha o primeiro que falta', () => {
    expect(resumirPassos({ obra: true, dia: false, foto: true, link: false })).toEqual({
      feitos: { obra: true, dia: false, foto: true, link: false },
      quantos: 2,
      proximo: 'dia',
    });
  });
});

describe('textos e rotas', () => {
  it('sem obra, todo botão começa por criar a obra', () => {
    expect(new Set(Object.values(rotasDosPassos(null)))).toEqual(new Set(['/obras?nova=1']));
  });

  it('com obra, cada botão leva à tela certa', () => {
    expect(rotasDosPassos(OBRA)).toEqual({
      obra: '/obras?nova=1',
      dia: `/obras/${OBRA}/diario/hoje`,
      foto: `/obras/${OBRA}/fotos`,
      link: `/obras/${OBRA}/link-do-dono`,
    });
    expect(firstSteps.progress(1, 4)).toBe('Primeiros passos, 1 de 4');
  });
});

describe('cartão dos primeiros passos', () => {
  it('no Início: passo 1 riscado, o próximo em destaque e o ✕ de fechar', () => {
    const html = renderToStaticMarkup(
      createElement(ListaDePrimeirosPassos, {
        passos: resumirPassos({ obra: true, dia: false, foto: false, link: false }),
        rotas: rotasDosPassos(OBRA),
        obraId: OBRA,
      }),
    );
    expect(html).toContain('Primeiros passos');
    expect(html).toContain('Em poucos minutos sua obra está no celular.');
    expect(html).toContain('<s>Cadastre a sua obra. Só o nome e o endereço.</s>');
    expect(html).not.toContain('Criar obra');
    expect(html).toMatch(/primeiros-passos__passo--proximo[^]*Registrar o dia/);
    expect(html).toContain('aria-valuenow="1"');
    expect(html).toContain('width:25%');
    expect(html).toContain('aria-label="Fechar lista"');
    expect(html).toContain(`value="${OBRA}"`);
  });

  it('nas boas-vindas: sem ✕, o próximo é criar a obra', () => {
    const html = renderToStaticMarkup(
      createElement(ListaDePrimeirosPassos, {
        passos: resumirPassos({ obra: false, dia: false, foto: false, link: false }),
        rotas: rotasDosPassos(null),
      }),
    );
    expect(html).not.toContain('Fechar lista');
    expect(html).toContain('href="/obras?nova=1"');
    expect(html).toMatch(/primeiros-passos__passo--proximo[^]*Criar obra/);
  });

  it('tudo feito: mensagem de pronto e o botão Fechar lista', () => {
    const html = renderToStaticMarkup(
      createElement(ListaDePrimeirosPassos, {
        passos: resumirPassos({ obra: true, dia: true, foto: true, link: true }),
        rotas: rotasDosPassos(OBRA),
        obraId: OBRA,
      }),
    );
    expect(html).toContain('primeiros-passos--pronto');
    expect(html).toContain('Pronto! Sua obra já está no OBRAMED. Agora é só registrar o dia a dia.');
    expect(html).toContain('>Fechar lista</button>');
    expect(html).not.toContain('<ol');
  });
});
