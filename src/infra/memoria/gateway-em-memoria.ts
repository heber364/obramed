import type {
  AssinaturaNoGateway,
  CobrancaNoGateway,
  GatewayDeCobranca,
  PedidoDeCheckout,
  PixDaCobranca,
} from '@/dominio/cobranca';
import { GatewayIndisponivel } from '@/dominio/cobranca';

/**
 * Gateway de cobrança em memória (#79), para os testes. Faz o papel do Asaas:
 * guarda as páginas de pagamento pedidas e deixa o teste montar assinaturas e
 * cobranças como se a pessoa tivesse pago lá.
 */
export interface GatewayEmMemoria extends GatewayDeCobranca {
  readonly checkouts: Map<string, PedidoDeCheckout>;
  readonly assinaturas: Map<string, AssinaturaNoGateway>;
  readonly cobrancas: Map<string, CobrancaNoGateway>;
  readonly pix: Map<string, PixDaCobranca>;
  readonly canceladas: string[];
  /** Próximas chamadas falham como se o gateway estivesse fora do ar. */
  foraDoAr: boolean;
}

export function criarGatewayEmMemoria(): GatewayEmMemoria {
  let n = 0;
  const g: GatewayEmMemoria = {
    nome: 'asaas',
    checkouts: new Map(),
    assinaturas: new Map(),
    cobrancas: new Map(),
    pix: new Map(),
    canceladas: [],
    foraDoAr: false,

    async criarCheckout(pedido) {
      if (g.foraDoAr) throw new GatewayIndisponivel('fora do ar');
      const id = `chk_memoria_${++n}`;
      g.checkouts.set(id, structuredClone(pedido));
      return { id, link: `https://sandbox.asaas.com/checkoutSession/show?id=${id}` };
    },

    async buscarAssinatura(id) {
      if (g.foraDoAr) throw new GatewayIndisponivel('fora do ar');
      const a = g.assinaturas.get(id);
      return a ? { ...a } : null;
    },

    async buscarCobranca(id) {
      if (g.foraDoAr) throw new GatewayIndisponivel('fora do ar');
      const c = g.cobrancas.get(id);
      return c ? { ...c } : null;
    },

    async pixDaCobranca(id) {
      if (g.foraDoAr) throw new GatewayIndisponivel('fora do ar');
      const c = g.cobrancas.get(id);
      if (!c || c.forma !== 'pix' || c.situacao === 'paga') return null;
      return g.pix.get(id) ?? null;
    },

    async cancelarAssinatura(id) {
      if (g.foraDoAr) throw new GatewayIndisponivel('fora do ar');
      const a = g.assinaturas.get(id);
      if (a) a.ativa = false;
      g.canceladas.push(id);
    },
  };
  return g;
}
