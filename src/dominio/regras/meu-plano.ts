import type { Assinatura, DadosDaCobranca, Papel } from '../entidades';
import { formatarData, hojeEmSaoPaulo } from '@/lib/datas';
import { formatarReais } from '@/lib/dinheiro';
import { COTA_POR_EMPRESA } from './fotos';
import {
  DIAS_DE_CARENCIA,
  DIAS_DE_TESTE,
  FOTOS_POR_OBRA_NO_FREE,
  OBRAS_ATIVAS_NO_FREE,
  planoVigente,
  podeMudarOPlano,
} from './planos';

// Tela Meu plano (#76): em que situação a conta está, a frase do topo e o
// botão. Os textos são os do marketing, aprovados pelo Héber em 18/12.

/** Preço do Pro por mês, em centavos (Héber, 18/12). O plano anual chega com a cobrança (#79). */
export const PRECO_DO_PRO_CENTAVOS = 7990;

export type SituacaoDoMeuPlano = 'gratis' | 'teste' | 'pro' | 'atrasado' | 'cancelado';

/** O que o botão do fim da tela faz. Quem faz é o fluxo da cobrança (#79). */
export type AcaoDoPlano = 'testar' | 'assinar' | 'cancelar-teste' | 'cancelar' | 'pagar' | 'voltar';

export interface BotaoDoPlano {
  acao: AcaoDoPlano;
  rotulo: string;
  /** Cancelar: a tela separa o botão com a linha vermelha. */
  perigo: boolean;
}

export interface LinhaDeUso {
  rotulo: string;
  valor: string;
}

export interface MeuPlano {
  situacao: SituacaoDoMeuPlano;
  /** Etiqueta ao lado do selo PRO. No Grátis não tem selo nem etiqueta. */
  etiqueta: string | null;
  frase: string;
  /** null para admin e membro: a tela mostra AVISO_PARA_QUEM_NAO_E_DONO. */
  botao: BotaoDoPlano | null;
  uso: LinhaDeUso[];
  /** De 0 a 100, para a barra do espaço de fotos da conta. */
  espacoUsadoPorcento: number;
}

export interface UsoDaConta {
  obrasAtivas: number;
  /** Bytes das fotos e miniaturas não excluídas. */
  espacoUsado: number;
}

export const AVISO_PARA_QUEM_NAO_E_DONO = 'Só o responsável pela conta pode mudar o plano.';

const UM_DIA_MS = 24 * 60 * 60 * 1000;
const UM_MB = 1024 * 1024;

const ETIQUETAS: Record<SituacaoDoMeuPlano, string | null> = {
  gratis: null,
  teste: 'Em teste',
  pro: 'Pro',
  atrasado: 'Atrasado',
  cancelado: 'Cancelado',
};

/** Data civil de um instante no fuso de São Paulo, como DD/MM/AAAA. */
function dataEmSaoPaulo(instante: Date): string {
  return formatarData(hojeEmSaoPaulo(instante));
}

/** Dias do calendário de São Paulo entre hoje e a data do instante. */
function diasAte(instante: Date, agora: Date): number {
  const de = Date.parse(`${hojeEmSaoPaulo(agora)}T00:00:00Z`);
  const ate = Date.parse(`${hojeEmSaoPaulo(instante)}T00:00:00Z`);
  return Math.round((ate - de) / UM_DIA_MS);
}

/**
 * Em que situação a conta está. Vale o plano vigente: um Pro que acabou de
 * vez (teste vencido, pagamento além da carência) é Grátis para a tela.
 */
export function situacaoDoMeuPlano(a: Assinatura, agora: Date): SituacaoDoMeuPlano {
  if (planoVigente(a, agora) === 'free') return 'gratis';
  if (a.situacao === 'teste' && a.testeAte !== null && a.testeAte.getTime() > agora.getTime()) return 'teste';
  if (a.situacao === 'atrasada') return 'atrasado';
  if (a.situacao === 'cancelada') return 'cancelado';
  // Pago e em dia. Se o pagamento venceu e a cobrança ainda não marcou o
  // atraso, a carência já está correndo: a tela trata como atraso.
  if (a.pagoAte !== null && a.pagoAte.getTime() <= agora.getTime()) return 'atrasado';
  return 'pro';
}

/** Ciclo e forma de pagamento: mudam o preço e o texto do Pix (#79). */
export type CobrancaDoMeuPlano = Pick<DadosDaCobranca, 'ciclo' | 'formaDePagamento'>;

const SEM_COBRANCA: CobrancaDoMeuPlano = { ciclo: null, formaDePagamento: null };

function fraseDoTopo(s: SituacaoDoMeuPlano, a: Assinatura, agora: Date, c: CobrancaDoMeuPlano): string {
  const preco = c.ciclo === 'anual' ? 'R$ 799' : `R$ ${formatarReais(PRECO_DO_PRO_CENTAVOS)}`;
  const pix = c.formaDePagamento === 'pix';
  switch (s) {
    case 'gratis':
      return 'Você está no plano grátis.';
    case 'teste': {
      const fim = a.testeAte as Date;
      const cobranca = pix
        ? `Em ${dataEmSaoPaulo(fim)} aparece aqui o Pix de ${preco} para continuar no Pro.`
        : `A primeira cobrança de ${preco} é em ${dataEmSaoPaulo(fim)}.`;
      const dias = diasAte(fim, agora);
      if (dias <= 0) return `O teste do Pro termina hoje. ${cobranca}`;
      return `Teste do Pro: ${dias === 1 ? 'falta 1 dia' : `faltam ${dias} dias`}. ${cobranca}`;
    }
    case 'pro':
      return pix
        ? `Você está no Pro. Em ${dataEmSaoPaulo(a.pagoAte as Date)} aparece aqui o Pix de ${preco} da próxima cobrança.`
        : `Você está no Pro. Próxima cobrança de ${preco} em ${dataEmSaoPaulo(a.pagoAte as Date)}.`;
    case 'atrasado': {
      const limite = new Date((a.pagoAte as Date).getTime() + DIAS_DE_CARENCIA * UM_DIA_MS);
      return `Não conseguimos receber o pagamento do Pro. Pague até ${dataEmSaoPaulo(limite)} para continuar no Pro.`;
    }
    case 'cancelado':
      return `Você cancelou o Pro. Ele vale até ${dataEmSaoPaulo(a.pagoAte as Date)} e depois sua conta volta para o grátis.`;
  }
}

function botaoDaSituacao(s: SituacaoDoMeuPlano, testeUsado: boolean): BotaoDoPlano {
  switch (s) {
    case 'gratis':
      return testeUsado
        ? { acao: 'assinar', rotulo: 'Assinar o Pro', perigo: false }
        : { acao: 'testar', rotulo: `Testar o Pro por ${DIAS_DE_TESTE} dias`, perigo: false };
    case 'teste':
      return { acao: 'cancelar-teste', rotulo: 'Cancelar o teste', perigo: true };
    case 'pro':
      return { acao: 'cancelar', rotulo: 'Cancelar assinatura', perigo: true };
    case 'atrasado':
      return { acao: 'pagar', rotulo: 'Pagar agora', perigo: false };
    case 'cancelado':
      return { acao: 'voltar', rotulo: 'Voltar a assinar', perigo: false };
  }
}

function megas(bytes: number): string {
  if (bytes > 0 && bytes < UM_MB) return 'menos de 1 MB';
  return `${Math.round(bytes / UM_MB)} MB`;
}

/** Tudo o que a tela Meu plano mostra, já com os textos. */
export function meuPlano(
  a: Assinatura,
  uso: UsoDaConta,
  papel: Papel | undefined,
  agora: Date,
  cobranca: CobrancaDoMeuPlano = SEM_COBRANCA,
): MeuPlano {
  const situacao = situacaoDoMeuPlano(a, agora);
  const noPro = situacao !== 'gratis';
  return {
    situacao,
    etiqueta: ETIQUETAS[situacao],
    frase: fraseDoTopo(situacao, a, agora, cobranca),
    botao: podeMudarOPlano(papel) ? botaoDaSituacao(situacao, a.testeAte !== null) : null,
    uso: [
      {
        rotulo: 'Obras ativas',
        valor: noPro ? `${uso.obrasAtivas}, sem limite` : `${uso.obrasAtivas} de ${OBRAS_ATIVAS_NO_FREE}`,
      },
      {
        rotulo: 'Fotos',
        valor: noPro ? 'sem limite por obra' : `até ${FOTOS_POR_OBRA_NO_FREE} por obra`,
      },
      {
        rotulo: 'Espaço de fotos da conta',
        valor: `${megas(uso.espacoUsado)} de ${Math.round(COTA_POR_EMPRESA / UM_MB)} MB`,
      },
    ],
    espacoUsadoPorcento: Math.min(100, Math.max(0, Math.round((uso.espacoUsado / COTA_POR_EMPRESA) * 100))),
  };
}
