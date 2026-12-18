// Telas da cobrança do Pro (#79): a escolha do ciclo, o resumo, as faixas do
// Início, a leitura da URL e a volta do Asaas.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/exigir-sessao', () => ({ exigirSessao: vi.fn() }));
vi.mock('@/infra/dados', () => ({ dados: vi.fn() }));

const { EscolhaDoCiclo, ResumoDoTeste, lerCiclo, lerErro, AvisoDeErro } =
  await import('@/app/(app)/plano/telas-da-cobranca');
const { Faixa, lerVolta } = await import('@/app/planos/faixa-da-cobranca');
const { GET } = await import('@/app/(app)/plano/retorno/route');

describe('telas da cobrança', () => {
  it('a escolha marca o anual, ou o ciclo que já era da conta', () => {
    expect(renderToStaticMarkup(createElement(EscolhaDoCiclo))).toMatch(/checked="" value="anual"/);
    expect(renderToStaticMarkup(createElement(EscolhaDoCiclo, { marcado: 'mensal' }))).toMatch(
      /checked="" value="mensal"/,
    );
  });

  it('o resumo mostra cada linha', () => {
    const html = renderToStaticMarkup(
      createElement(ResumoDoTeste, { ciclo: 'mensal', linhas: [['Hoje', 'R$ 0,00']] }),
    );
    expect(html).toContain('Resumo · mensal');
    expect(html).toContain('<dt>Hoje</dt><dd>R$ 0,00</dd>');
  });

  it('a URL só escolhe entre os valores conhecidos', () => {
    expect(lerCiclo('mensal')).toBe('mensal');
    expect(lerCiclo('semanal')).toBe('anual');
    expect(lerErro('asaas')).toBe('asaas');
    expect(lerErro('<script>')).toBeUndefined();
    expect(lerVolta('feito')).toBe('feito');
    expect(lerVolta('outra')).toBeNull();
    expect(lerVolta(undefined)).toBeNull();
    expect(renderToStaticMarkup(createElement(AvisoDeErro, { erro: undefined }))).toBe('');
  });

  it('cobrança recusada é alerta, com Pagar agora', () => {
    const html = renderToStaticMarkup(
      createElement(Faixa, { faixa: { tipo: 'atrasado', texto: 'Não conseguimos receber', acao: 'pagar' } }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('faixa-do-plano--erro');
    expect(html).toContain('href="/plano/pagar"');
  });

  it('fim do teste leva a Meu plano', () => {
    const html = renderToStaticMarkup(
      createElement(Faixa, { faixa: { tipo: 'fim-do-teste', texto: 'Seu teste termina', acao: 'ver' } }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('href="/plano"');
    expect(html).not.toContain('Pagar agora');
  });

  it('a volta do Asaas só escolhe o aviso do Início', () => {
    const volta = (pagamento: string) =>
      GET(new NextRequest(`https://app.exemplo.com/plano/retorno?pagamento=${pagamento}`)).headers.get(
        'location',
      );
    expect(volta('feito')).toBe('https://app.exemplo.com/obras?plano=feito');
    expect(volta('cancelado')).toBe('https://app.exemplo.com/obras?plano=sem-concluir');
    expect(volta('expirado')).toBe('https://app.exemplo.com/obras?plano=sem-concluir');
    expect(volta('https://outro.site')).toBe('https://app.exemplo.com/obras?plano=sem-concluir');
  });
});
