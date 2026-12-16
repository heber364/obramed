import { z } from 'zod';

// O que a tela manda para a rota do PDF, pela URL. A data é conferida de novo
// em resolverPeriodo (dia que não existe, início depois do fim).

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const pedidoDoRelatorio = z.object({
  periodo: z.enum(['mes', 'mes-anterior', 'inicio', 'datas']),
  de: data.optional(),
  ate: data.optional(),
});

export type PedidoDoRelatorio = z.infer<typeof pedidoDoRelatorio>;
