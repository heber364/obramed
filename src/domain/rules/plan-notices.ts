import type { Assinatura, CicloDoPro, DadosDaCobranca } from '../entities';
import { formatDate, todayInSaoPaulo } from '@/lib/dates';
import { billing as T } from '@/i18n/pt-BR/billing';
import { fimDoDia, somarDias } from './billing';
import { DIAS_DE_CARENCIA, DIAS_DE_TESTE, planoVigente } from './plans';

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
  return formatDate(todayInSaoPaulo(instante));
}

/** A data do fim do teste se ele começar agora. */
export function fimDoTesteQueComecaAgora(agora: Date): Date {
  return fimDoDia(somarDias(todayInSaoPaulo(agora), DIAS_DE_TESTE));
}

/** Até quando dá para pagar sem sair do Pro: o fim do período pago mais a carência. */
export function pagueAte(pagoAte: Date): Date {
  return new Date(pagoAte.getTime() + DIAS_DE_CARENCIA * UM_DIA_MS);
}

export const ESCOLHA = {
  titulo: T.choice.title,
  anual: { rotulo: T.choice.annual.label, texto: T.choice.annual.text },
  mensal: { rotulo: T.choice.monthly.label, texto: T.choice.monthly.text },
  botao: T.choice.button,
} as const;

export function textoDoTesteComCartao(ciclo: CicloDoPro, fim: Date): string {
  return T.trial.withCard(precoNoTexto(ciclo), dataNoTexto(fim));
}

export function textoDoTesteComPix(ciclo: CicloDoPro, fim: Date): string {
  return T.trial.withPix(precoNoTexto(ciclo), dataNoTexto(fim));
}

export function textoDoCancelar(noTeste: boolean, ate: Date): { titulo: string; texto: string } {
  return noTeste
    ? {
        titulo: T.cancel.trialTitle,
        texto: T.cancel.trialText(dataNoTexto(ate), DIAS_DE_TESTE),
      }
    : {
        titulo: T.cancel.subscriptionTitle,
        texto: T.cancel.subscriptionText(dataNoTexto(ate)),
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
  return T.cancel.confirmation(dataNoTexto(ate));
}

export const PIX = {
  titulo: T.pix.title,
  texto: T.pix.text,
  copiar: T.pix.copy,
  copiado: T.pix.copied,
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
      texto: T.banner.backToFree,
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
      texto: T.banner.overdue(dataNoTexto(pagueAte(a.pagoAte))),
      acao: 'pagar',
    };
  }

  // Pix: no fim do teste (o teste acabou e a carência corre) ou quando o
  // gateway abriu o Pix do mês.
  const pixDoFimDoTeste = a.situacao === 'teste' && !noTeste;
  if (c.formaDePagamento === 'pix' && a.pagoAte && (pixDoFimDoTeste || c.cobrancaPendenteId)) {
    return {
      tipo: 'pix-pronto',
      texto: T.banner.pixReady(preco, dataNoTexto(pagueAte(a.pagoAte))),
      acao: 'pagar',
    };
  }

  if (noTeste && a.testeAte) {
    const dias = Math.round(
      (Date.parse(`${todayInSaoPaulo(a.testeAte)}T00:00:00Z`) -
        Date.parse(`${todayInSaoPaulo(agora)}T00:00:00Z`)) /
        UM_DIA_MS,
    );
    if (dias > 3) return null;
    const fim = dataNoTexto(a.testeAte);
    return {
      tipo: 'fim-do-teste',
      texto:
        c.formaDePagamento === 'pix' ? T.banner.trialEndsPix(fim, preco) : T.banner.trialEndsCard(fim, preco),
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
          texto: T.comeBack.unfinishedPro,
          tentarDeNovo: false,
        }
      : {
          tom: 'alerta',
          texto: T.comeBack.unfinishedFree,
          tentarDeNovo: true,
        };
  }
  if (a.situacao === 'teste' && a.testeAte && a.testeAte.getTime() > agora.getTime()) {
    return {
      tom: 'sucesso',
      texto: T.comeBack.trialStarted(dataNoTexto(a.testeAte)),
      tentarDeNovo: false,
    };
  }
  if (a.situacao === 'ativa' && a.pagoAte) {
    const texto =
      c.formaDePagamento === 'pix'
        ? T.comeBack.paidPix(dataNoTexto(a.pagoAte))
        : T.comeBack.activeCard(precoNoTexto(c.ciclo), dataNoTexto(a.pagoAte));
    return { tom: 'sucesso', texto, tentarDeNovo: false };
  }
  // O aviso do Asaas ainda não chegou: o Pro aparece assim que ele confirmar.
  return {
    tom: 'sucesso',
    texto: T.comeBack.waiting,
    tentarDeNovo: false,
  };
}
