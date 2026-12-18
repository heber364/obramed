import { describe, expect, it } from 'vitest';
import type { Assinatura } from '@/dominio/entidades';
import {
  DIAS_DE_CARENCIA,
  FOTOS_POR_OBRA_NO_FREE,
  limiteDeFotosPorObra,
  limiteDeObras,
  obrasSoConsulta,
  planoVigente,
  podeMudarOPlano,
} from '@/dominio/regras/planos';

const DIA = 24 * 60 * 60 * 1000;
const agora = new Date('2026-12-18T12:00:00Z');
const em = (dias: number) => new Date(agora.getTime() + dias * DIA);
const assinatura = (a: Partial<Assinatura>): Assinatura => ({
  plano: 'free',
  situacao: null,
  testeAte: null,
  pagoAte: null,
  ...a,
});

describe('planoVigente', () => {
  it('Grátis é Grátis, mesmo com datas', () => {
    expect(planoVigente(assinatura({}), agora)).toBe('free');
    expect(planoVigente(assinatura({ pagoAte: em(30) }), agora)).toBe('free');
  });

  it('teste do Pro vale até o fim do teste', () => {
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'teste', testeAte: em(1) }), agora)).toBe('pro');
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'teste', testeAte: em(-1) }), agora)).toBe(
      'free',
    );
  });

  it('Pro pago vale até pago_ate mais a carência', () => {
    expect(DIAS_DE_CARENCIA).toBe(3);
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'ativa', pagoAte: em(10) }), agora)).toBe('pro');
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'atrasada', pagoAte: em(-2) }), agora)).toBe(
      'pro',
    );
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'atrasada', pagoAte: em(-4) }), agora)).toBe(
      'free',
    );
  });

  it('cancelado vale até pago_ate, sem carência (#79)', () => {
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'cancelada', pagoAte: em(1) }), agora)).toBe(
      'pro',
    );
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'cancelada', pagoAte: em(-1) }), agora)).toBe(
      'free',
    );
  });

  it('teste com Pix vencido: a carência é o prazo do primeiro Pix (#79)', () => {
    const pix = { plano: 'pro' as const, situacao: 'teste' as const, testeAte: em(-1), pagoAte: em(-1) };
    expect(planoVigente(assinatura(pix), agora)).toBe('pro');
    expect(planoVigente(assinatura({ ...pix, testeAte: em(-4), pagoAte: em(-4) }), agora)).toBe('free');
  });

  it('teste vencido não vira Pro pela data de teste em situação ativa', () => {
    expect(planoVigente(assinatura({ plano: 'pro', situacao: 'ativa', testeAte: em(5) }), agora)).toBe(
      'free',
    );
  });
});

describe('limites', () => {
  it('Grátis tem 3 obras e 30 fotos por obra; Pro, sem limite', () => {
    expect(limiteDeObras('free')).toBe(3);
    expect(limiteDeObras('pro')).toBeNull();
    expect(FOTOS_POR_OBRA_NO_FREE).toBe(30);
    expect(limiteDeFotosPorObra('free')).toBe(30);
    expect(limiteDeFotosPorObra('pro')).toBeNull();
  });

  it('só consulta: as ativas além do limite, pela ordem de criação', () => {
    const obras = [
      { id: 'e', criadoEm: em(-1) },
      { id: 'a', criadoEm: em(-5) },
      { id: 'c', criadoEm: em(-3) },
      { id: 'b', criadoEm: em(-4) },
      { id: 'd', criadoEm: em(-3) },
    ];
    expect(obrasSoConsulta(obras, 3)).toEqual(new Set(['d', 'e']));
    expect(obrasSoConsulta(obras, null)).toEqual(new Set());
    expect(obrasSoConsulta(obras.slice(0, 2), 3)).toEqual(new Set());
  });
});

describe('podeMudarOPlano', () => {
  it('só o dono muda o plano', () => {
    expect(podeMudarOPlano('dono')).toBe(true);
    expect(podeMudarOPlano('admin')).toBe(false);
    expect(podeMudarOPlano('membro')).toBe(false);
    expect(podeMudarOPlano(undefined)).toBe(false);
  });
});
