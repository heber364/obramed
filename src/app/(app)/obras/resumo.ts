// Textos e números da tela inicial da obra (especificação na issue #11).
// Funções puras: a feature 2 vai passar os totais de verdade; até lá, zero.

import { diaDaObra, formatarData } from '@/lib/datas';
import { formatarReais } from '@/lib/dinheiro';

/** "Dia 3 · começou em 02/09/2026", "Dia 1 · começou hoje" ou "Começa em 10/09/2026". */
export function subtituloDaObra(inicio: string | null, hoje: string): string | null {
  if (!inicio) return null;
  if (inicio > hoje) return `Começa em ${formatarData(inicio)}`;
  if (inicio === hoje) return 'Dia 1 · começou hoje';
  return `Dia ${diaDaObra(inicio, hoje)} · começou em ${formatarData(inicio)}`;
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
  const numero = formatarReais(gastoCentavos);
  const previsto = previstoCentavos ? `R$ ${formatarReais(previstoCentavos)}` : null;
  if (gastoCentavos === 0) {
    return {
      numero,
      legenda: previsto ? `Nenhuma despesa ainda · previsto ${previsto}` : 'Nenhuma despesa ainda',
      acimaDoPrevisto: false,
    };
  }
  if (!previstoCentavos) return { numero, legenda: 'Sem valor previsto', acimaDoPrevisto: false };
  const pct = Math.round((gastoCentavos / previstoCentavos) * 100);
  return {
    numero,
    legenda: `${pct}% dos ${previsto} previstos`,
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
  const numero = formatarReais(valor);
  const negativo = valor < 0;
  const rotuloAcessivel = `${negativo ? 'menos ' : ''}R$ ${numero}`;
  if (entrouCentavos === 0 && saiuCentavos === 0) {
    return {
      numero,
      negativo,
      rotuloAcessivel,
      legenda: 'Lance a primeira receita ou despesa para o saldo aparecer.',
    };
  }
  if (negativo) {
    return {
      numero,
      negativo,
      rotuloAcessivel,
      legenda: 'Saiu mais do que entrou. Faltam receitas lançadas?',
    };
  }
  return {
    numero,
    negativo,
    rotuloAcessivel,
    legenda: `Entrou R$ ${formatarReais(entrouCentavos)} · saiu R$ ${formatarReais(saiuCentavos)}`,
  };
}
