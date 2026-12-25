import { ownerPage as T } from '@/i18n/pt-BR/owner-link';
import { dayAndTime, todayInSaoPaulo, longDayLabel, weekdayAndDate } from '@/lib/dates';

// Small pure helpers for the owner page (issue 15). The words are in
// src/i18n/pt-BR/owner-link.ts. No React, to test.

/** "Atualizado hoje, 16/12, às 17h40" ou "Atualizado em 15/12, às 09h00". */
export function textoDaAtualizacao(atualizadoEm: Date, agora: Date = new Date()): string {
  const [dia, hora] = dayAndTime(atualizadoEm).split(', ');
  const ehHoje = todayInSaoPaulo(atualizadoEm) === todayInSaoPaulo(agora);
  return T.updated(ehHoje, dia ?? '', hora ?? '');
}

/** "Hoje · Terça, 16/12", "Ontem · Segunda, 15/12" ou "Domingo, 14/12". */
export function rotuloDoDiaPublico(data: string, hoje: string): string {
  return longDayLabel(data, hoje);
}

/** Texto alternativo da foto: "Foto de terça, 16/12". */
export function textoDaFoto(data: string, posicao: number, total: number): string {
  const dia = weekdayAndDate(data);
  return T.photoAlt(`${dia.charAt(0).toLowerCase()}${dia.slice(1)}`, posicao, total);
}

/**
 * Quantas fotos aparecem no card do dia e quantas ficam no bloco "+N".
 * Até 4 aparecem todas; com mais, 3 e o bloco.
 */
export function fotosDoCard(total: number): { mostrar: number; resto: number } {
  if (total <= 4) return { mostrar: total, resto: 0 };
  return { mostrar: 3, resto: total - 3 };
}

/** "Obra de Lima Construções · começou em 02/09/2026". */
export function linhaDaEmpresa(empresa: string, inicio: string | null): string {
  if (!inicio) return T.company(empresa);
  return T.companyStarted(empresa, `${inicio.slice(8, 10)}/${inicio.slice(5, 7)}/${inicio.slice(0, 4)}`);
}
