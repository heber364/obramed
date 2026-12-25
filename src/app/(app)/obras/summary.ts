// Textos e números da tela inicial da obra (especificação na issue #11).
// Funções puras: os totais vêm dos lançamentos (issue #12).

import { projectDay, formatDate } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.summary;

/** "Dia 3 · começou em 02/09/2026", "Dia 1 · começou hoje" ou "Começa em 10/09/2026". */
export function subtituloDaObra(inicio: string | null, hoje: string): string | null {
  if (!inicio) return null;
  if (inicio > hoje) return T.startsOn(formatDate(inicio));
  if (inicio === hoje) return T.startedToday;
  return T.dayStartedOn(projectDay(inicio, hoje), formatDate(inicio));
}

/** Número acima de 10 caracteres usa a fonte menor, para nunca quebrar linha. */
export function numeroLongo(texto: string): boolean {
  return texto.length > 10;
}

export interface TotalGasto {
  numero: string;
  legenda: string;
  acimaDoPrevisto: boolean;
}

export function totalGasto(gastoCentavos: number, previstoCentavos: number | null): TotalGasto {
  const numero = formatReais(gastoCentavos);
  const previsto = previstoCentavos ? `R$ ${formatReais(previstoCentavos)}` : null;
  if (gastoCentavos === 0) {
    return {
      numero,
      legenda: previsto ? T.noExpenseYetWithExpected(previsto) : T.noExpenseYet,
      acimaDoPrevisto: false,
    };
  }
  if (!previstoCentavos) return { numero, legenda: T.noExpected, acimaDoPrevisto: false };
  const pct = Math.round((gastoCentavos / previstoCentavos) * 100);
  return {
    numero,
    legenda: T.percentOfExpected(pct, previsto!),
    acimaDoPrevisto: gastoCentavos > previstoCentavos,
  };
}

export interface Saldo {
  numero: string;
  negativo: boolean;
  /** Texto para leitor de tela, com "menos" no lugar do sinal. */
  rotuloAcessivel: string;
  legenda: string;
}

export function saldo(entrouCentavos: number, saiuCentavos: number): Saldo {
  const valor = entrouCentavos - saiuCentavos;
  const numero = formatReais(valor);
  const negativo = valor < 0;
  const rotuloAcessivel = `${negativo ? `${T.minus} ` : ''}R$ ${numero}`;
  if (entrouCentavos === 0 && saiuCentavos === 0) {
    return {
      numero,
      negativo,
      rotuloAcessivel,
      legenda: T.balanceEmpty,
    };
  }
  if (negativo) {
    return {
      numero,
      negativo,
      rotuloAcessivel,
      legenda: T.balanceNegative,
    };
  }
  return {
    numero,
    negativo,
    rotuloAcessivel,
    legenda: T.balanceInOut(formatReais(entrouCentavos), formatReais(saiuCentavos)),
  };
}
