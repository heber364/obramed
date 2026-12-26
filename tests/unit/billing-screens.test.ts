// Pro billing screens (issue 79): the cycle choice, the summary, the Home
// strips, the URL reading and the return from Asaas.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/auth/require-session', () => ({ requireSession: vi.fn() }));
vi.mock('@/infra/data', () => ({ data: vi.fn() }));

const {
  CycleChoice: CycleChoice,
  TestSummary: TestSummary,
  readCycle: readCycle,
  readError: readError,
  ErrorNotice: ErrorNotice,
} = await import('@/app/(app)/plano/billing-screens');
const { Banner: Banner, readReturn: readReturn } = await import('@/app/plans/billing-banner');
const { GET } = await import('@/app/(app)/plano/retorno/route');

describe('billing screens', () => {
  it("the choice selects yearly, or the account's existing cycle", () => {
    expect(renderToStaticMarkup(createElement(CycleChoice))).toMatch(/checked="" value="anual"/);
    expect(renderToStaticMarkup(createElement(CycleChoice, { marked: 'mensal' }))).toMatch(
      /checked="" value="mensal"/,
    );
  });

  it('the summary shows each line', () => {
    const html = renderToStaticMarkup(
      createElement(TestSummary, { title: 'Resumo do teste', lines: [['Hoje', 'R$ 0,00']] }),
    );
    expect(html).toContain('Resumo do teste');
    expect(html).toContain('<dt>Hoje</dt><dd>R$ 0,00</dd>');
  });

  it('the URL only chooses between the known values', () => {
    expect(readCycle('mensal')).toBe('mensal');
    expect(readCycle('semanal')).toBe('anual');
    expect(readError('asaas')).toBe('asaas');
    expect(readError('<script>')).toBeUndefined();
    expect(readReturn('feito')).toBe('feito');
    expect(readReturn('outra')).toBeNull();
    expect(readReturn(undefined)).toBeNull();
    expect(renderToStaticMarkup(createElement(ErrorNotice, { error: undefined }))).toBe('');
  });

  it('a declined charge is an alert, with Pay now', () => {
    const html = renderToStaticMarkup(
      createElement(Banner, {
        banner: { type: 'atrasado', text: 'Não conseguimos receber', action: 'pagar' },
      }),
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('faixa-do-plano--erro');
    expect(html).toContain('href="/plano/pagar"');
  });

  it('end of the trial leads to My plan', () => {
    const html = renderToStaticMarkup(
      createElement(Banner, { banner: { type: 'fim-do-teste', text: 'Seu teste termina', action: 'ver' } }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('href="/plano"');
    expect(html).not.toContain('Pagar agora');
  });

  it('the return from Asaas only chooses the Home notice', () => {
    const back = (payment: string) =>
      GET(new NextRequest(`https://app.exemplo.com/plano/retorno?pagamento=${payment}`)).headers.get(
        'location',
      );
    expect(back('feito')).toBe('https://app.exemplo.com/obras?plano=feito');
    expect(back('cancelado')).toBe('https://app.exemplo.com/obras?plano=sem-concluir');
    expect(back('expirado')).toBe('https://app.exemplo.com/obras?plano=sem-concluir');
    expect(back('https://outro.site')).toBe('https://app.exemplo.com/obras?plano=sem-concluir');
  });
});
