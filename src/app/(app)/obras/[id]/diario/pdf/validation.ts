import { z } from 'zod';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';

// O que a tela manda para a rota do PDF do diário, pela URL (#74). As datas
// são conferidas de novo em resolverPeriodoDoPdf (dia que não existe, início
// depois do fim, mais de 31 dias).

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
/** Caixa marcada chega como "1"; desmarcada não chega. */
const caixa = z.enum(['0', '1']).optional();

export const pedidoDoPdfDoDiario = z.object({
  periodo: z.enum(['dia', 'semana', 'mes', 'datas']),
  dia: data,
  de: data.optional(),
  ate: data.optional(),
  fotos: caixa,
  nomes: caixa,
});

export type PedidoDoPdfDoDiario = z.infer<typeof pedidoDoPdfDoDiario>;

export const MENSAGENS_DO_PDF = {
  periodoInvalido: T.pdf.errors.invalidPeriod,
  periodoInvertido: T.pdf.errors.invertedPeriod,
  periodoLongo: T.pdf.errors.periodTooLong,
  soPro: T.pdf.errors.proOnly,
  semObra: T.pdf.errors.noProject,
} as const;
