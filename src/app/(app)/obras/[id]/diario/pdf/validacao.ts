import { z } from 'zod';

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
  periodoInvalido: 'Confira as datas do período.',
  periodoInvertido: 'A data de início precisa vir antes da data de fim.',
  periodoLongo: 'O PDF vai até 31 dias. Escolha um período menor.',
  soPro: 'O PDF do diário é do plano Pro. No plano grátis, mande o link do dono.',
  semObra: 'Essa obra não está mais aqui.',
} as const;
