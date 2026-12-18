// Textos e faixas da cobrança do Pro (#79): qual faixa aparece no Início da
// obra, o aviso da volta do Asaas e os textos com data e preço.
import { describe, expect, it } from 'vitest';
import type { Assinatura } from '@/dominio/entidades';
import {
  avisoDaVolta,
  faixaDoPlano,
  fimDoTesteQueComecaAgora,
  pagueAte,
  telaDoCancelar,
  precoNoTexto,
  textoDoCancelar,
  textoDoTesteComCartao,
  textoDoTesteComPix,
} from '@/dominio/regras/avisos-do-plano';

const AGORA = new Date('2026-12-18T18:00:00Z');
const DIA = 24 * 60 * 60 * 1000;
const em = (dias: number) => new Date(AGORA.getTime() + dias * DIA);

const gratis: Assinatura = { plano: 'free', situacao: null, testeAte: null, pagoAte: null };
const teste = (dias: number): Assinatura => ({
  plano: 'pro',
  situacao: 'teste',
  testeAte: em(dias),
  pagoAte: em(dias),
});
const ativa: Assinatura = { plano: 'pro', situacao: 'ativa', testeAte: null, pagoAte: em(20) };
const cartao = { ciclo: 'mensal' as const, formaDePagamento: 'cartao' as const, cobrancaPendenteId: null };
const pix = { ciclo: 'anual' as const, formaDePagamento: 'pix' as const, cobrancaPendenteId: null };

describe('textos da cobrança', () => {
  it('preço do ciclo como o marketing escreve', () => {
    expect(precoNoTexto('mensal')).toBe('R$ 79,90');
    expect(precoNoTexto('anual')).toBe('R$ 799');
    expect(precoNoTexto(null)).toBe('R$ 79,90');
  });

  it('o teste que começa hoje acaba em 14 dias, e o Pix tem 3 dias de carência', () => {
    const fim = fimDoTesteQueComecaAgora(AGORA);
    expect(textoDoTesteComCartao('mensal', fim)).toContain('R$ 79,90 só acontece em 01/01/2027');
    expect(textoDoTesteComPix('anual', fim)).toContain('Em 01/01/2027');
    expect(textoDoTesteComPix('anual', fim)).toContain('R$ 799');
    expect(pagueAte(fim).toISOString()).toBe('2027-01-05T02:59:59.999Z');
  });

  it('cancelar no teste diz que não cobra; na assinatura, até quando vale', () => {
    expect(textoDoCancelar(true, em(5)).texto).toContain('Você não será cobrado');
    expect(textoDoCancelar(false, em(5)).titulo).toBe('Cancelar a assinatura do Pro?');
  });

  it('a tela de cancelar vê se ainda é o teste', () => {
    expect(telaDoCancelar(teste(5), AGORA)).toMatchObject({
      noTeste: true,
      titulo: 'Cancelar o teste do Pro?',
    });
    expect(telaDoCancelar(teste(-1), AGORA).noTeste).toBe(false);
    expect(telaDoCancelar(ativa, AGORA).texto).toContain(`até ${'07/01/2027'}`);
  });
});

describe('faixa do Início da obra', () => {
  it('no grátis de sempre e no Pro em dia, nenhuma', () => {
    expect(faixaDoPlano(gratis, cartao, true, AGORA)).toBeNull();
    expect(faixaDoPlano(ativa, cartao, true, AGORA)).toBeNull();
    expect(faixaDoPlano(teste(10), cartao, true, AGORA)).toBeNull();
  });

  it('nos 3 últimos dias do teste, avisa conforme a forma de pagamento', () => {
    expect(faixaDoPlano(teste(2), cartao, true, AGORA)).toMatchObject({
      tipo: 'fim-do-teste',
      acao: 'ver',
      texto: expect.stringContaining('cobramos R$ 79,90 no cartão'),
    });
    expect(faixaDoPlano(teste(2), pix, true, AGORA)?.texto).toContain('aparece aqui o Pix de R$ 799');
  });

  it('teste com Pix que acabou: o Pix está pronto para pagar', () => {
    expect(faixaDoPlano(teste(-1), pix, true, AGORA)).toMatchObject({ tipo: 'pix-pronto', acao: 'pagar' });
  });

  it('Pix do mês aberto pelo Asaas: pronto para pagar', () => {
    const comPendente = { ...pix, cobrancaPendenteId: 'pay_1' };
    expect(faixaDoPlano(ativa, comPendente, true, AGORA)?.tipo).toBe('pix-pronto');
  });

  it('cartão recusado: faixa de atraso com Pagar agora', () => {
    const atrasada: Assinatura = { ...ativa, situacao: 'atrasada', pagoAte: em(-1) };
    expect(faixaDoPlano(atrasada, cartao, true, AGORA)).toMatchObject({ tipo: 'atrasado', acao: 'pagar' });
  });

  it('quem não é dono não vê as faixas de pagar', () => {
    expect(faixaDoPlano(teste(2), cartao, false, AGORA)).toBeNull();
    expect(faixaDoPlano(teste(-1), pix, false, AGORA)).toBeNull();
  });

  it('depois da carência, todos veem que a conta voltou para o grátis', () => {
    const passou: Assinatura = { ...ativa, situacao: 'atrasada', pagoAte: em(-5) };
    expect(faixaDoPlano(passou, cartao, false, AGORA)).toMatchObject({
      tipo: 'voltou-ao-gratis',
      acao: null,
    });
  });

  it('com o Pro cancelado ainda valendo, nenhuma', () => {
    const cancelada: Assinatura = { ...ativa, situacao: 'cancelada' };
    expect(faixaDoPlano(cancelada, cartao, true, AGORA)).toBeNull();
  });
});

describe('aviso da volta do Asaas', () => {
  it('saiu sem cadastrar o cartão: continua no grátis, com Tentar de novo', () => {
    expect(avisoDaVolta('sem-concluir', gratis, cartao, AGORA)).toMatchObject({
      tom: 'alerta',
      tentarDeNovo: true,
    });
  });

  it('saiu sem pagar estando no Pro: nada mudou', () => {
    expect(avisoDaVolta('sem-concluir', teste(-1), pix, AGORA)).toMatchObject({
      tom: 'alerta',
      tentarDeNovo: false,
    });
  });

  it('teste começou', () => {
    expect(avisoDaVolta('feito', teste(14), cartao, AGORA).texto).toContain('o teste do Pro começou');
    expect(avisoDaVolta('teste-pix', teste(14), pix, AGORA).tom).toBe('sucesso');
  });

  it('Pro ativo, no Pix e no cartão', () => {
    expect(avisoDaVolta('feito', ativa, pix, AGORA).texto).toContain('Pagamento recebido');
    expect(avisoDaVolta('feito', ativa, cartao, AGORA).texto).toContain('próxima cobrança de R$ 79,90');
  });

  it('o aviso do Asaas ainda não chegou', () => {
    expect(avisoDaVolta('feito', gratis, cartao, AGORA).texto).toContain('Assim que ele confirmar');
  });
});
