import type { Assinatura, Papel } from '../entidades';

// Planos Grátis e Pro (#75). Os números ficam aqui, num lugar só, e o banco
// espelha os que ele também confere (migração 0010: limite_de_obras e a
// carência em plano_vigente). Um teste de integração confere os dois lados.

export type Plano = 'free' | 'pro';

/** Obras ativas no Grátis. No Pro, sem limite. Decidido pelo Héber em 18/12. */
export const OBRAS_ATIVAS_NO_FREE = 3;

/** Fotos por obra no Grátis (design da #75, 18/12). No Pro, só a cota de espaço. */
export const FOTOS_POR_OBRA_NO_FREE = 30;

/** Dias de teste do Pro (proposta do marketing, 18/12). Quem liga é a cobrança. */
export const DIAS_DE_TESTE = 14;

/** Dias depois de pago_ate em que o Pro ainda vale (atraso do pagamento). */
export const DIAS_DE_CARENCIA = 3;

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/**
 * O plano que vale agora. Pro só com teste em dia, ou com pagamento em dia
 * mais a carência. O mesmo cálculo de plano_vigente no banco.
 */
export function planoVigente(a: Assinatura, agora: Date): Plano {
  if (a.plano !== 'pro') return 'free';
  const t = agora.getTime();
  if (a.situacao === 'teste' && a.testeAte !== null && a.testeAte.getTime() > t) return 'pro';
  // Cancelado vale até o fim do período pago, sem carência (#79).
  const carencia = a.situacao === 'cancelada' ? 0 : DIAS_DE_CARENCIA * UM_DIA_MS;
  if (a.pagoAte !== null && a.pagoAte.getTime() + carencia > t) return 'pro';
  return 'free';
}

/**
 * Só o dono da conta testa, assina, paga ou cancela o Pro (#76). Quem não é
 * da empresa (undefined) também não.
 */
export function podeMudarOPlano(papel: Papel | undefined): boolean {
  return papel === 'dono';
}

/** Obras ativas que o plano permite; `null` é sem limite. */
export function limiteDeObras(plano: Plano): number | null {
  return plano === 'pro' ? null : OBRAS_ATIVAS_NO_FREE;
}

/**
 * Ligar a despesa a uma etapa e ver o total por etapa é do Pro (decisão do
 * Héber em 18/12, issue 105). A volta ao Grátis mantém os vínculos já gravados.
 */
export function temDespesaPorEtapa(plano: Plano): boolean {
  return plano === 'pro';
}

/** Fotos por obra que o plano permite; `null` é sem limite (só a cota). */
export function limiteDeFotosPorObra(plano: Plano): number | null {
  return plano === 'pro' ? null : FOTOS_POR_OBRA_NO_FREE;
}

/**
 * Obras que ficam só para consulta: as ativas além do limite, pela ordem de
 * criação (a mais antiga continua editável). Só acontece quando o Pro acaba,
 * e nada é apagado. O mesmo cálculo de obra_so_consulta no banco.
 */
export function obrasSoConsulta(
  ativas: readonly { id: string; criadoEm: Date }[],
  limite: number | null,
): Set<string> {
  if (limite === null) return new Set();
  const emOrdem = [...ativas].sort(
    (a, b) => a.criadoEm.getTime() - b.criadoEm.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  return new Set(emOrdem.slice(limite).map((o) => o.id));
}

/**
 * O banco recusou criar ou desarquivar uma obra além do limite do plano
 * (erro OB001). Acontece quando dois pedidos correm juntos: a conta do
 * servidor deixou os dois passarem, a trava do banco deixou só um.
 */
export class LimiteDoPlano extends Error {
  constructor() {
    super('limite de obras do plano');
    this.name = 'LimiteDoPlano';
  }
}

/** O banco recusou mudar uma obra que está só para consulta (erro OB002). */
export class ObraSoConsulta extends Error {
  constructor() {
    super('obra só para consulta');
    this.name = 'ObraSoConsulta';
  }
}

/** Quem mudou o plano não é o dono da conta (erro OB003 do banco). */
export class SoODonoMudaOPlano extends Error {
  constructor() {
    super('só o dono da conta muda o plano');
    this.name = 'SoODonoMudaOPlano';
  }
}

/** A conta já usou o teste do Pro (erro OB004). */
export class TesteJaUsado extends Error {
  constructor() {
    super('o teste do Pro já foi usado');
    this.name = 'TesteJaUsado';
  }
}

/** A assinatura não está numa situação que permita o pedido (erro OB005). */
export class AssinaturaEmOutraSituacao extends Error {
  constructor() {
    super('a assinatura não permite este pedido agora');
    this.name = 'AssinaturaEmOutraSituacao';
  }
}
