import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth, lowercaseMonthName, weekdayAndDate } from '@/lib/dates';
import type { PeriodoDoPdf } from '@/domain/rules/diary-pdf';

// Contas da tela "PDF do diário" e da folha "Compartilhar o diário" (#74,
// boards D2-compartilhar e D2-pdf-periodo). Sem servidor nem pdfkit: a tela
// do navegador também usa.

export function diasRegistrados(n: number): string {
  return T.pdf.daysRecorded(n);
}

export function textoDasFotos(n: number): string {
  return T.pdf.photoCount(n);
}

/** "13 a 19/12"; se a semana passa de um mês para outro, "29/11 a 05/12". */
export function rotuloDaSemana(de: string, ate: string): string {
  return de.slice(5, 7) === ate.slice(5, 7)
    ? T.pdf.dateRange(de.slice(8, 10), dayAndMonth(ate))
    : T.pdf.dateRange(dayAndMonth(de), dayAndMonth(ate));
}

/** A linha de baixo de cada opção pronta: "Terça, 15/12 · 1 dia registrado". */
export function detalheDaOpcao(
  escolha: 'dia' | 'semana' | 'mes',
  periodo: PeriodoDoPdf,
  dias: number,
): string {
  const quando =
    escolha === 'dia'
      ? weekdayAndDate(periodo.de)
      : escolha === 'semana'
        ? rotuloDaSemana(periodo.de, periodo.ate)
        : lowercaseMonthName(periodo.de.slice(0, 7));
  return T.pdf.join(quando, diasRegistrados(dias));
}

/** "Até 4 por dia · 31 fotos". Em "Escolher datas" a conta só sai no PDF. */
export function detalheDasFotos(porDia: number, total: number | null): string {
  return total === null
    ? T.pdf.upToPerDay(porDia)
    : T.pdf.join(T.pdf.upToPerDay(porDia), textoDasFotos(total));
}

/** "4,1 MB" ou "820 KB". */
export function tamanhoDoArquivo(bytes: number): string {
  if (bytes < 1024 * 1024) return T.pdf.kilobytes(Math.max(1, Math.round(bytes / 1024)));
  return T.pdf.megabytes(
    (bytes / (1024 * 1024)).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }),
  );
}

/** "12 dias · 31 fotos · 4,1 MB"; sem fotos, sem a parte das fotos. */
export function resumoDoArquivo(dias: number, fotos: number, bytes: number): string {
  const partes = [T.pdf.dayCount(dias)];
  if (fotos > 0) partes.push(textoDasFotos(fotos));
  partes.push(tamanhoDoArquivo(bytes));
  return T.pdf.join(...partes);
}
