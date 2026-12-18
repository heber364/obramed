import { describe, expect, it } from 'vitest';
import type { Assinatura } from '@/dominio/entidades';
import { meuPlano, situacaoDoMeuPlano } from '@/dominio/regras/meu-plano';

// 18/12/2026 às 15h em São Paulo (18h UTC).
const AGORA = new Date('2026-12-18T18:00:00Z');
const MB = 1024 * 1024;

const gratis: Assinatura = { plano: 'free', situacao: null, testeAte: null, pagoAte: null };
const uso = { obrasAtivas: 2, espacoUsado: 120 * MB };

function teste(fimUtc: string): Assinatura {
  return { plano: 'pro', situacao: 'teste', testeAte: new Date(fimUtc), pagoAte: null };
}

function pago(situacao: Assinatura['situacao'], pagoAteUtc: string): Assinatura {
  return { plano: 'pro', situacao, testeAte: null, pagoAte: new Date(pagoAteUtc) };
}

describe('meuPlano: frase e botão de cada situação', () => {
  it('grátis sem teste usado convida a testar', () => {
    const p = meuPlano(gratis, uso, 'dono', AGORA);
    expect(p.situacao).toBe('gratis');
    expect(p.etiqueta).toBeNull();
    expect(p.frase).toBe('Você está no plano grátis.');
    expect(p.botao).toEqual({ acao: 'testar', rotulo: 'Testar o Pro por 14 dias', perigo: false });
  });

  it('grátis com o teste já usado convida a assinar', () => {
    const vencido = { ...teste('2026-12-01T12:00:00Z') };
    const p = meuPlano(vencido, uso, 'dono', AGORA);
    expect(p.situacao).toBe('gratis');
    expect(p.botao).toEqual({ acao: 'assinar', rotulo: 'Assinar o Pro', perigo: false });
  });

  it('teste conta os dias no calendário de São Paulo', () => {
    // 21/12 à 1h em São Paulo: 3 dias de calendário, mesmo com menos de 72h.
    const p = meuPlano(teste('2026-12-21T04:00:00Z'), uso, 'dono', AGORA);
    expect(p.situacao).toBe('teste');
    expect(p.etiqueta).toBe('Em teste');
    expect(p.frase).toBe('Teste do Pro: faltam 3 dias. A primeira cobrança de R$ 79,90 é em 21/12/2026.');
    expect(p.botao).toEqual({ acao: 'cancelar-teste', rotulo: 'Cancelar o teste', perigo: true });
  });

  it('teste com 1 dia fala no singular', () => {
    expect(meuPlano(teste('2026-12-19T20:00:00Z'), uso, 'dono', AGORA).frase).toMatch(
      /^Teste do Pro: falta 1 dia\./,
    );
  });

  it('no último dia, o teste termina hoje', () => {
    // 23h30 em São Paulo: ainda é 18/12 lá, já é 19/12 em UTC.
    const p = meuPlano(teste('2026-12-19T02:30:00Z'), uso, 'dono', AGORA);
    expect(p.frase).toBe('O teste do Pro termina hoje. A primeira cobrança de R$ 79,90 é em 18/12/2026.');
  });

  it('Pro ativo mostra a próxima cobrança', () => {
    const p = meuPlano(pago('ativa', '2027-01-18T12:00:00Z'), uso, 'dono', AGORA);
    expect(p.situacao).toBe('pro');
    expect(p.etiqueta).toBe('Pro');
    expect(p.frase).toBe('Você está no Pro. Próxima cobrança de R$ 79,90 em 18/01/2027.');
    expect(p.botao).toEqual({ acao: 'cancelar', rotulo: 'Cancelar assinatura', perigo: true });
  });

  it('atraso dá a data limite com a carência de 3 dias', () => {
    const p = meuPlano(pago('atrasada', '2026-12-17T12:00:00Z'), uso, 'dono', AGORA);
    expect(p.situacao).toBe('atrasado');
    expect(p.etiqueta).toBe('Atrasado');
    expect(p.frase).toBe(
      'Não conseguimos receber o pagamento do Pro. Pague até 20/12/2026 para continuar no Pro.',
    );
    expect(p.botao).toEqual({ acao: 'pagar', rotulo: 'Pagar agora', perigo: false });
  });

  it('pagamento vencido sem aviso da cobrança já conta como atraso', () => {
    expect(situacaoDoMeuPlano(pago('ativa', '2026-12-17T12:00:00Z'), AGORA)).toBe('atrasado');
  });

  it('atraso além da carência volta para o grátis', () => {
    expect(situacaoDoMeuPlano(pago('atrasada', '2026-12-10T12:00:00Z'), AGORA)).toBe('gratis');
  });

  it('cancelado ainda no período pago diz até quando vale', () => {
    const p = meuPlano(pago('cancelada', '2027-01-05T12:00:00Z'), uso, 'dono', AGORA);
    expect(p.situacao).toBe('cancelado');
    expect(p.etiqueta).toBe('Cancelado');
    expect(p.frase).toBe(
      'Você cancelou o Pro. Ele vale até 05/01/2027 e depois sua conta volta para o grátis.',
    );
    expect(p.botao).toEqual({ acao: 'voltar', rotulo: 'Voltar a assinar', perigo: false });
  });

  it('admin e membro não recebem botão', () => {
    expect(meuPlano(gratis, uso, 'admin', AGORA).botao).toBeNull();
    expect(meuPlano(pago('ativa', '2027-01-18T12:00:00Z'), uso, 'membro', AGORA).botao).toBeNull();
    expect(meuPlano(gratis, uso, undefined, AGORA).botao).toBeNull();
  });
});

describe('meuPlano: uso', () => {
  it('no grátis mostra os limites', () => {
    expect(meuPlano(gratis, uso, 'dono', AGORA).uso).toEqual([
      { rotulo: 'Obras ativas', valor: '2 de 3' },
      { rotulo: 'Fotos', valor: 'até 30 por obra' },
      { rotulo: 'Espaço de fotos da conta', valor: '120 MB de 500 MB' },
    ]);
  });

  it('no Pro, obras e fotos sem limite; o espaço é o mesmo', () => {
    const p = meuPlano(
      teste('2027-01-01T12:00:00Z'),
      { obrasAtivas: 4, espacoUsado: 120 * MB },
      'dono',
      AGORA,
    );
    expect(p.uso).toEqual([
      { rotulo: 'Obras ativas', valor: '4, sem limite' },
      { rotulo: 'Fotos', valor: 'sem limite por obra' },
      { rotulo: 'Espaço de fotos da conta', valor: '120 MB de 500 MB' },
    ]);
    expect(p.espacoUsadoPorcento).toBe(24);
  });

  it('pouco espaço usado não aparece como 0 MB, e a barra não passa de 100', () => {
    expect(meuPlano(gratis, { obrasAtivas: 0, espacoUsado: 300_000 }, 'dono', AGORA).uso[2]?.valor).toBe(
      'menos de 1 MB de 500 MB',
    );
    expect(meuPlano(gratis, { obrasAtivas: 0, espacoUsado: 0 }, 'dono', AGORA).uso[2]?.valor).toBe(
      '0 MB de 500 MB',
    );
    expect(
      meuPlano(gratis, { obrasAtivas: 0, espacoUsado: 600 * MB }, 'dono', AGORA).espacoUsadoPorcento,
    ).toBe(100);
  });
});
