import type { CicloDoPro, FormaDePagamento } from './entidades';

/**
 * Porta do gateway de cobrança do Pro (#79). Hoje o Asaas sandbox; nos testes
 * e em desenvolvimento sem chave, um adaptador em memória. Trocar de gateway
 * é escrever outro adaptador desta porta.
 *
 * A porta nunca recebe nem devolve número de cartão: o cartão é digitado na
 * página do gateway, e daqui só volta o final (4 dígitos).
 */
export interface GatewayDeCobranca {
  /** Nome gravado na assinatura e nos eventos, como 'asaas'. */
  readonly nome: string;
  /** Página de pagamento do gateway para assinar o Pro. */
  criarCheckout(pedido: PedidoDeCheckout): Promise<CheckoutCriado>;
  /** null se não existe no gateway. */
  buscarAssinatura(id: string): Promise<AssinaturaNoGateway | null>;
  /** null se não existe no gateway. */
  buscarCobranca(id: string): Promise<CobrancaNoGateway | null>;
  /** O Pix de uma cobrança em aberto. null se ela não é Pix ou já foi paga. */
  pixDaCobranca(id: string): Promise<PixDaCobranca | null>;
  /** Encerra a assinatura no gateway: nada mais é cobrado. */
  cancelarAssinatura(id: string): Promise<void>;
}

export interface PedidoDeCheckout {
  ciclo: CicloDoPro;
  valorEmCentavos: number;
  formas: FormaDePagamento[];
  /** Dia da primeira cobrança (AAAA-MM-DD): hoje, ou o fim do teste. */
  primeiraCobranca: string;
  /** Para onde o gateway devolve a pessoa. */
  voltas: { sucesso: string; cancelado: string; expirado: string };
}

export interface CheckoutCriado {
  id: string;
  /** Endereço da página de pagamento, no domínio do gateway. */
  link: string;
}

export interface AssinaturaNoGateway {
  id: string;
  clienteId: string | null;
  checkoutId: string | null;
  ciclo: CicloDoPro | null;
  valorEmCentavos: number;
  forma: FormaDePagamento | null;
  /** AAAA-MM-DD. */
  criadaEm: string | null;
  /** AAAA-MM-DD. */
  proximaCobranca: string | null;
  ativa: boolean;
}

export type SituacaoDaCobrancaNoGateway = 'pendente' | 'paga' | 'atrasada' | 'estornada' | 'outra';

export interface CobrancaNoGateway {
  id: string;
  assinaturaId: string | null;
  checkoutId: string | null;
  clienteId: string | null;
  valorEmCentavos: number;
  forma: FormaDePagamento | null;
  situacao: SituacaoDaCobrancaNoGateway;
  /** AAAA-MM-DD. */
  vencimento: string;
  finalDoCartao: string | null;
  /** Página do gateway para pagar esta cobrança (Pix ou cartão), no domínio dele. */
  linkDaFatura: string | null;
  removida: boolean;
}

export interface PixDaCobranca {
  copiaECola: string;
  /** PNG em base64, sem o prefixo data:. */
  imagemPngBase64: string;
  expiraEm: Date | null;
}

/** O gateway respondeu com erro ou não respondeu. O webhook pede reenvio. */
export class GatewayIndisponivel extends Error {
  constructor(motivo: string) {
    super(`gateway de cobrança indisponível: ${motivo}`);
    this.name = 'GatewayIndisponivel';
  }
}
