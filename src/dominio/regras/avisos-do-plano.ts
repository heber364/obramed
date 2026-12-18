import type { Assinatura, CicloDoPro, DadosDaCobranca } from '../entidades';
import { formatarData, hojeEmSaoPaulo } from '@/lib/datas';
import { fimDoDia, somarDias } from './cobranca';
import { DIAS_DE_CARENCIA, DIAS_DE_TESTE, planoVigente } from './planos';

// Textos das telas e faixas da cobrança do Pro (#79). São os do marketing na
// issue #79 (Héber, 18/12). Onde o texto diz R$ 79,90, quem escolheu o anual
// vê R$ 799.

const UM_DIA_MS = 24 * 60 * 60 * 1000;

/** "R$ 79,90" ou "R$ 799", como o marketing escreve. */
export function precoNoTexto(ciclo: CicloDoPro | null): string {
  return ciclo === 'anual' ? 'R$ 799' : 'R$ 79,90';
}

/** DD/MM/AAAA no fuso de São Paulo. */
export function dataNoTexto(instante: Date): string {
  return formatarData(hojeEmSaoPaulo(instante));
}

/** A data do fim do teste se ele começar agora. */
export function fimDoTesteQueComecaAgora(agora: Date): Date {
  return fimDoDia(somarDias(hojeEmSaoPaulo(agora), DIAS_DE_TESTE));
}

/** Até quando dá para pagar sem sair do Pro: o fim do período pago mais a carência. */
export function pagueAte(pagoAte: Date): Date {
  return new Date(pagoAte.getTime() + DIAS_DE_CARENCIA * UM_DIA_MS);
}

export const ESCOLHA = {
  titulo: 'Escolha como pagar o Pro',
  anual: { rotulo: 'Anual', texto: 'R$ 799 por ano. Você economiza R$ 159,80, o mesmo que dois meses.' },
  mensal: { rotulo: 'Mensal', texto: 'R$ 79,90 por mês. Cancele quando quiser.' },
  botao: 'Continuar',
} as const;

export function textoDoTesteComCartao(ciclo: CicloDoPro, fim: Date): string {
  return (
    'Você cadastra o cartão agora, na página segura do Asaas, nosso parceiro de pagamento. ' +
    'O OBRAMED não vê o número do seu cartão. ' +
    `A primeira cobrança de ${precoNoTexto(ciclo)} só acontece em ${dataNoTexto(fim)}. ` +
    'Cancele antes e não paga nada.'
  );
}

export function textoDoTesteComPix(ciclo: CicloDoPro, fim: Date): string {
  return (
    `Você começa agora, sem cartão. Em ${dataNoTexto(fim)}, no fim do teste, aparece aqui no app um Pix de ` +
    `${precoNoTexto(ciclo)} para continuar no Pro. Se não pagar, sua conta volta para o grátis, sem perder nada.`
  );
}

export function textoDoCancelar(noTeste: boolean, ate: Date): { titulo: string; texto: string } {
  return noTeste
    ? {
        titulo: 'Cancelar o teste do Pro?',
        texto: `Você não será cobrado. O Pro continua até ${dataNoTexto(ate)}, o fim dos ${DIAS_DE_TESTE} dias, e depois sua conta volta para o grátis, sem perder nada.`,
      }
    : {
        titulo: 'Cancelar a assinatura do Pro?',
        texto: `O Pro vale até ${dataNoTexto(ate)}, o fim do período pago. Depois sua conta volta para o grátis, sem perder nada.`,
      };
}

/** A tela de cancelar: se ainda é o teste e até quando o Pro vale depois de cancelar. */
export function telaDoCancelar(
  a: Assinatura,
  agora: Date,
): { noTeste: boolean; titulo: string; texto: string } {
  const noTeste = a.situacao === 'teste' && a.testeAte !== null && a.testeAte.getTime() > agora.getTime();
  const ate = (noTeste ? a.testeAte : a.pagoAte) ?? a.testeAte ?? agora;
  return { noTeste, ...textoDoCancelar(noTeste, ate) };
}

export function confirmacaoDoCancelar(ate: Date): string {
  return `Assinatura cancelada. O Pro vale até ${dataNoTexto(ate)}.`;
}

export const PIX = {
  titulo: 'Pague com Pix',
  texto:
    'Copie o código ou leia o QR code no app do seu banco. Quando o pagamento for confirmado, o Pro continua sem você fazer mais nada.',
  copiar: 'Copiar código Pix',
  copiado: 'Código copiado',
} as const;

export type TipoDaFaixa = 'fim-do-teste' | 'pix-pronto' | 'atrasado' | 'voltou-ao-gratis';

export interface FaixaDoPlano {
  tipo: TipoDaFaixa;
  texto: string;
  /** 'pagar' mostra o botão Pagar agora; 'ver' o link Ver meu plano. */
  acao: 'pagar' | 'ver' | null;
}

type Cobranca = Pick<DadosDaCobranca, 'ciclo' | 'formaDePagamento' | 'cobrancaPendenteId'>;

/**
 * A faixa do topo do Início da obra, se houver. As que pedem pagamento só
 * aparecem para quem pode pagar (o dono); a volta ao Grátis, para todos.
 */
export function faixaDoPlano(
  a: Assinatura,
  c: Cobranca,
  podeAssinar: boolean,
  agora: Date,
): FaixaDoPlano | null {
  const vigente = planoVigente(a, agora);
  if (vigente === 'free') {
    if (a.plano !== 'pro') return null;
    return {
      tipo: 'voltou-ao-gratis',
      texto: 'Sua conta voltou para o plano grátis. Nada foi apagado.',
      acao: null,
    };
  }
  if (!podeAssinar || a.situacao === 'cancelada') return null;
  const preco = precoNoTexto(c.ciclo);
  const t = agora.getTime();
  const noTeste = a.situacao === 'teste' && a.testeAte !== null && a.testeAte.getTime() > t;

  if (a.situacao === 'atrasada' && c.formaDePagamento !== 'pix' && a.pagoAte) {
    return {
      tipo: 'atrasado',
      texto: `Não conseguimos receber o pagamento do Pro. Pague por Pix ou cartão até ${dataNoTexto(pagueAte(a.pagoAte))} para continuar no Pro.`,
      acao: 'pagar',
    };
  }

  // Pix: no fim do teste (o teste acabou e a carência corre) ou quando o
  // gateway abriu o Pix do mês.
  const pixDoFimDoTeste = a.situacao === 'teste' && !noTeste;
  if (c.formaDePagamento === 'pix' && a.pagoAte && (pixDoFimDoTeste || c.cobrancaPendenteId)) {
    return {
      tipo: 'pix-pronto',
      texto: `Seu Pix de ${preco} está pronto. Pague até ${dataNoTexto(pagueAte(a.pagoAte))} para continuar no Pro.`,
      acao: 'pagar',
    };
  }

  if (noTeste && a.testeAte) {
    const dias = Math.round(
      (Date.parse(`${hojeEmSaoPaulo(a.testeAte)}T00:00:00Z`) -
        Date.parse(`${hojeEmSaoPaulo(agora)}T00:00:00Z`)) /
        UM_DIA_MS,
    );
    if (dias > 3) return null;
    const fim = dataNoTexto(a.testeAte);
    return {
      tipo: 'fim-do-teste',
      texto:
        c.formaDePagamento === 'pix'
          ? `Seu teste do Pro termina em ${fim}. Nesse dia aparece aqui o Pix de ${preco} para continuar no Pro.`
          : `Seu teste do Pro termina em ${fim}. Nesse dia cobramos ${preco} no cartão que você cadastrou.`,
      acao: 'ver',
    };
  }
  return null;
}

export type VoltaDoGateway = 'feito' | 'sem-concluir' | 'teste-pix';

export interface AvisoDaVolta {
  tom: 'sucesso' | 'alerta';
  texto: string;
  /** Tentar de novo, quando a pessoa saiu do Asaas sem concluir. */
  tentarDeNovo: boolean;
}

/** O aviso do Início quando a pessoa volta do Asaas ou começa o teste com Pix. */
export function avisoDaVolta(volta: VoltaDoGateway, a: Assinatura, c: Cobranca, agora: Date): AvisoDaVolta {
  if (volta === 'sem-concluir') {
    return planoVigente(a, agora) === 'pro'
      ? {
          tom: 'alerta',
          texto: 'O pagamento não foi concluído. Nada mudou no seu plano.',
          tentarDeNovo: false,
        }
      : {
          tom: 'alerta',
          texto: 'O cartão não foi cadastrado, então o teste não começou. Você continua no plano grátis.',
          tentarDeNovo: true,
        };
  }
  if (a.situacao === 'teste' && a.testeAte && a.testeAte.getTime() > agora.getTime()) {
    return {
      tom: 'sucesso',
      texto: `Pronto, o teste do Pro começou. Ele vai até ${dataNoTexto(a.testeAte)}.`,
      tentarDeNovo: false,
    };
  }
  if (a.situacao === 'ativa' && a.pagoAte) {
    const texto =
      c.formaDePagamento === 'pix'
        ? `Pagamento recebido. Seu Pro está ativo até ${dataNoTexto(a.pagoAte)}.`
        : `Sua assinatura do Pro está ativa. A próxima cobrança de ${precoNoTexto(c.ciclo)} é em ${dataNoTexto(a.pagoAte)}.`;
    return { tom: 'sucesso', texto, tentarDeNovo: false };
  }
  // O aviso do Asaas ainda não chegou: o Pro aparece assim que ele confirmar.
  return {
    tom: 'sucesso',
    texto: 'Recebemos sua volta do Asaas. Assim que ele confirmar, o Pro aparece aqui.',
    tentarDeNovo: false,
  };
}
