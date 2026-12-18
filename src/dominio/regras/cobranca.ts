import type { GatewayDeCobranca, PedidoDeCheckout } from '../cobranca';
import type {
  Assinatura,
  CicloDoPro,
  ContextoEmpresa,
  EventoDeCobranca,
  FormaDePagamento,
  MudancaDaAssinatura,
  ResultadoDoEvento,
} from '../entidades';
import type { CobrancaRepositorio, Dados } from '../repositorios';
import { hojeEmSaoPaulo } from '@/lib/datas';
import {
  AssinaturaEmOutraSituacao,
  DIAS_DE_TESTE,
  planoVigente,
  podeMudarOPlano,
  SoODonoMudaOPlano,
  TesteJaUsado,
} from './planos';
import { PRECO_DO_PRO_CENTAVOS } from './meu-plano';

// Cobrança do Pro pelo gateway (#79). Duas metades: o pedido da página de
// pagamento (checkout) e a leitura dos avisos do webhook. O aviso só diz "algo
// mudou no objeto X": o que muda sai sempre da API do gateway, nunca do corpo
// do aviso. Assim um aviso falso com o token certo e uma cobrança que não existe
// não libera nada.

/** Preço por ciclo, em centavos (Héber e marketing, 18/12): anual R$ 799. */
export const PRECOS_DO_PRO: Readonly<Record<CicloDoPro, number>> = {
  mensal: PRECO_DO_PRO_CENTAVOS,
  anual: 79900,
};

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Soma dias a uma data AAAA-MM-DD. */
export function somarDias(data: string, dias: number): string {
  const [, a, m, d] = DATA.exec(data) ?? [];
  if (!a) throw new Error('data inválida');
  const t = Date.UTC(Number(a), Number(m) - 1, Number(d) + dias);
  return new Date(t).toISOString().slice(0, 10);
}

/** Soma um mês ou um ano. 31/01 + 1 mês = 28 ou 29/02 (o último dia do mês). */
export function somarCiclo(data: string, ciclo: CicloDoPro): string {
  const [, a, m, d] = DATA.exec(data) ?? [];
  if (!a) throw new Error('data inválida');
  const ano = Number(a) + (ciclo === 'anual' ? 1 : 0);
  const mes = Number(m) - 1 + (ciclo === 'mensal' ? 1 : 0);
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const t = Date.UTC(ano, mes, Math.min(Number(d), ultimoDia));
  return new Date(t).toISOString().slice(0, 10);
}

/** O último instante de um dia em São Paulo: até quando algo "vale até" esse dia. */
export function fimDoDia(data: string): Date {
  if (!DATA.test(data)) throw new Error('data inválida');
  return new Date(`${data}T23:59:59.999-03:00`);
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/**
 * O pedido da página de pagamento. Com teste: só cartão, e a primeira cobrança
 * fica para o fim dos 14 dias (o gateway guarda o cartão e só cobra nesse dia).
 * Sem teste: cartão ou Pix, cobrança hoje. `origem` é o endereço da app
 * (https://...), para onde o gateway devolve a pessoa.
 */
export function pedidoDeCheckout(
  ciclo: CicloDoPro,
  comTeste: boolean,
  origem: string,
  agora: Date = new Date(),
): PedidoDeCheckout {
  const url = new URL(origem);
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) {
    throw new Error('origem da app precisa ser https');
  }
  const base = url.origin;
  const hoje = hojeEmSaoPaulo(agora);
  return {
    ciclo,
    valorEmCentavos: PRECOS_DO_PRO[ciclo],
    formas: comTeste ? ['cartao'] : ['cartao', 'pix'],
    primeiraCobranca: comTeste ? somarDias(hoje, DIAS_DE_TESTE) : hoje,
    voltas: {
      sucesso: `${base}/plano/retorno?pagamento=feito`,
      cancelado: `${base}/plano/retorno?pagamento=cancelado`,
      expirado: `${base}/plano/retorno?pagamento=expirado`,
    },
  };
}

/** O que o webhook recebe, já validado. Só ids: o resto vem da API. */
export interface AvisoDoGateway {
  id: string;
  tipo: string;
  cobrancaId: string | null;
  assinaturaId: string | null;
}

const PAGAMENTO_FEITO = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']);
const PAGAMENTO_EM_ATRASO = new Set(['PAYMENT_OVERDUE', 'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED']);
const ASSINATURA_MUDOU = new Set([
  'SUBSCRIPTION_CREATED',
  'SUBSCRIPTION_UPDATED',
  'SUBSCRIPTION_INACTIVATED',
  'SUBSCRIPTION_DELETED',
]);

/** Os tipos de aviso que mudam alguma coisa. Os outros são aceitos e ignorados. */
export function avisoInteressa(tipo: string): boolean {
  return (
    PAGAMENTO_FEITO.has(tipo) ||
    PAGAMENTO_EM_ATRASO.has(tipo) ||
    ASSINATURA_MUDOU.has(tipo) ||
    tipo === 'PAYMENT_CREATED'
  );
}

/**
 * Lê na API do gateway o objeto do aviso e diz o que muda na assinatura.
 * null: nada a fazer (objeto que não existe, não é de uma assinatura do Pro,
 * valor menor que o preço, ou tipo que não interessa). Erro de rede ou do
 * gateway sobe como GatewayIndisponivel, para o webhook pedir reenvio.
 */
export async function eventoDoAviso(
  aviso: AvisoDoGateway,
  gateway: GatewayDeCobranca,
): Promise<EventoDeCobranca | null> {
  if (!avisoInteressa(aviso.tipo)) return null;

  if (ASSINATURA_MUDOU.has(aviso.tipo)) {
    if (!aviso.assinaturaId) return null;
    const assinatura = await gateway.buscarAssinatura(aviso.assinaturaId);
    if (!assinatura) return null;
    const base = {
      gateway: gateway.nome,
      eventoId: aviso.id,
      tipo: aviso.tipo,
      assinaturaId: assinatura.id,
      checkoutId: assinatura.checkoutId,
      clienteId: assinatura.clienteId,
    };
    if (!assinatura.ativa) {
      return { ...base, mudanca: { situacao: 'cancelada', proximaCobranca: null, cobrancaPendenteId: null } };
    }
    if (!assinatura.ciclo || assinatura.valorEmCentavos < PRECOS_DO_PRO[assinatura.ciclo]) return null;
    const mudanca: MudancaDaAssinatura = {
      ciclo: assinatura.ciclo,
      formaDePagamento: assinatura.forma,
      proximaCobranca: assinatura.proximaCobranca ? fimDoDia(assinatura.proximaCobranca) : null,
    };
    // Assinatura nova com a primeira cobrança no fim do teste: começa o teste
    // com cartão. O Pro vale até a primeira cobrança; se ela falhar, a carência
    // conta daí.
    if (
      aviso.tipo === 'SUBSCRIPTION_CREATED' &&
      assinatura.criadaEm &&
      assinatura.proximaCobranca &&
      diasEntre(assinatura.criadaEm, assinatura.proximaCobranca) >= DIAS_DE_TESTE - 1
    ) {
      const fim = fimDoDia(assinatura.proximaCobranca);
      Object.assign(mudanca, { plano: 'pro', situacao: 'teste', testeAte: fim, pagoAte: fim });
    }
    return { ...base, mudanca };
  }

  if (!aviso.cobrancaId) return null;
  const cobranca = await gateway.buscarCobranca(aviso.cobrancaId);
  if (!cobranca || cobranca.removida || !cobranca.assinaturaId) return null;
  const assinatura = await gateway.buscarAssinatura(cobranca.assinaturaId);
  if (!assinatura?.ativa || !assinatura.ciclo) return null;
  const base = {
    gateway: gateway.nome,
    eventoId: aviso.id,
    tipo: aviso.tipo,
    assinaturaId: assinatura.id,
    checkoutId: assinatura.checkoutId ?? cobranca.checkoutId,
    clienteId: assinatura.clienteId ?? cobranca.clienteId,
  };

  if (PAGAMENTO_FEITO.has(aviso.tipo)) {
    if (cobranca.situacao !== 'paga') return null;
    if (cobranca.valorEmCentavos < PRECOS_DO_PRO[assinatura.ciclo]) return null;
    const ate = fimDoDia(somarCiclo(cobranca.vencimento, assinatura.ciclo));
    return {
      ...base,
      mudanca: {
        plano: 'pro',
        situacao: 'ativa',
        pagoAte: ate,
        proximaCobranca: ate,
        ciclo: assinatura.ciclo,
        formaDePagamento: cobranca.forma,
        finalDoCartao: cobranca.forma === 'cartao' ? cobranca.finalDoCartao : null,
        cobrancaPendenteId: null,
      },
    };
  }

  if (PAGAMENTO_EM_ATRASO.has(aviso.tipo)) {
    if (cobranca.situacao === 'paga' || cobranca.situacao === 'estornada') return null;
    return { ...base, mudanca: { situacao: 'atrasada', cobrancaPendenteId: cobranca.id } };
  }

  // PAYMENT_CREATED: só o Pix em aberto interessa (a tela mostra o código).
  if (cobranca.forma !== 'pix' || cobranca.situacao !== 'pendente') return null;
  return { ...base, mudanca: { cobrancaPendenteId: cobranca.id } };
}

export type ResultadoDoAviso = ResultadoDoEvento | 'ignorado';

/** Do aviso à assinatura: confere na API e aplica uma vez só. */
export async function processarAviso(
  aviso: AvisoDoGateway,
  gateway: GatewayDeCobranca,
  cobranca: CobrancaRepositorio,
): Promise<ResultadoDoAviso> {
  const evento = await eventoDoAviso(aviso, gateway);
  if (!evento) return 'ignorado';
  return cobranca.aplicarEvento(evento);
}

/**
 * O dono vai assinar o Pro: cria a página de pagamento no gateway e guarda o
 * checkout para o webhook achar a empresa. Devolve o endereço da página. O
 * banco confere de novo o dono e o teste já usado (OB003, OB004); se recusar,
 * a página criada só expira sem uso.
 */
export async function abrirCheckout(
  dados: Pick<Dados, 'naEmpresa'>,
  ctx: ContextoEmpresa,
  gateway: GatewayDeCobranca,
  pedido: { ciclo: CicloDoPro; comTeste: boolean; origem: string },
  agora: Date = new Date(),
): Promise<string> {
  return dados.naEmpresa(ctx, async (repos) => {
    if (!podeMudarOPlano(await repos.membros.meuPapel())) throw new SoODonoMudaOPlano();
    const assinatura = await repos.assinatura.daEmpresa();
    const cobranca = await repos.assinatura.cobranca();
    if (pedido.comTeste && (assinatura.testeAte !== null || assinatura.plano === 'pro')) {
      throw new TesteJaUsado();
    }
    if (!podeAbrirCheckout(assinatura, cobranca.formaDePagamento, agora)) {
      throw new AssinaturaEmOutraSituacao();
    }
    const criado = await gateway.criarCheckout(
      pedidoDeCheckout(pedido.ciclo, pedido.comTeste, pedido.origem, agora),
    );
    await repos.assinatura.iniciarCheckout(gateway.nome, criado.id, pedido.comTeste);
    return criado.link;
  });
}

/**
 * Pode ir para a página de pagamento: no Grátis, com o Pro cancelado, ou no
 * teste com Pix (é o pagamento do fim do teste). Com o Pro em dia ou em atraso
 * no cartão, não: abriria uma segunda assinatura.
 */
export function podeAbrirCheckout(a: Assinatura, forma: FormaDePagamento | null, agora: Date): boolean {
  if (a.plano !== 'pro' || planoVigente(a, agora) === 'free') return true;
  if (a.situacao === 'cancelada') return true;
  return a.situacao === 'teste' && forma === 'pix';
}

/**
 * O dono cancela o Pro: encerra a assinatura no gateway e depois marca no
 * banco. Nessa ordem, se o gateway falhar nada muda e a pessoa tenta de novo;
 * se o banco falhar depois, o aviso do gateway (assinatura removida) termina o
 * cancelamento. Devolve até quando o Pro vale.
 */
export async function cancelarPro(
  dados: Pick<Dados, 'naEmpresa'>,
  ctx: ContextoEmpresa,
  gateway: GatewayDeCobranca,
): Promise<Date> {
  return dados.naEmpresa(ctx, async (repos) => {
    if (!podeMudarOPlano(await repos.membros.meuPapel())) throw new SoODonoMudaOPlano();
    const assinatura = await repos.assinatura.daEmpresa();
    if (assinatura.plano !== 'pro' || !SITUACOES_QUE_CANCELAM.has(assinatura.situacao)) {
      throw new AssinaturaEmOutraSituacao();
    }
    const { gatewayAssinaturaId } = await repos.assinatura.cobranca();
    if (gatewayAssinaturaId) await gateway.cancelarAssinatura(gatewayAssinaturaId);
    return repos.assinatura.cancelar();
  });
}

const SITUACOES_QUE_CANCELAM = new Set<Assinatura['situacao']>(['teste', 'ativa', 'atrasada']);
