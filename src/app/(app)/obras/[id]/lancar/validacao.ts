import { z } from 'zod';
import type { Categoria, TipoDeLancamento } from '@/dominio/entidades';
import { ehCategoriaDoTipo, VALOR_MAXIMO_CENTAVOS } from '@/dominio/regras/lancamentos';
import { ehDataValida, hojeEmSaoPaulo } from '@/lib/datas';

// O teclado manda o valor já em centavos, só dígitos. A data vem do botão
// Data; sem data, vale hoje no fuso de São Paulo.
//
// Etapa (issue 105): sem o campo no formulário, a etapa fica como está (undefined);
// vazio é "Sem etapa" (null); senão, o id da etapa. Se a etapa pode ser
// gravada (plano Pro, etapa ativa da obra) quem decide é a regra no servidor.

const vazioVira = (padrao: () => unknown) => (v: unknown) =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '') ? padrao() : v;

export const lancamentoSchema = z
  .object({
    tipo: z.enum(['despesa', 'receita'], { message: 'Escolha despesa ou receita.' }),
    categoria: z.string(),
    valorCentavos: z
      .string()
      .regex(/^\d{1,10}$/, 'Digite o valor.')
      .transform(Number)
      .refine((v) => v > 0, 'Digite o valor.')
      .refine((v) => v <= VALOR_MAXIMO_CENTAVOS, 'O valor vai até R$ 9.999.999,99.'),
    data: z.preprocess(
      vazioVira(() => hojeEmSaoPaulo()),
      z.string().trim().refine(ehDataValida, 'Escolha uma data válida.'),
    ),
    descricao: z.preprocess(
      vazioVira(() => null),
      z.string().trim().max(120, 'Use até 120 letras na descrição.').nullable(),
    ),
    etapaId: z
      .union([z.literal(''), z.uuid({ message: 'Escolha uma etapa da lista.' })], {
        message: 'Escolha uma etapa da lista.',
      })
      .nullish()
      .transform((v) => (v === null || v === undefined ? undefined : v === '' ? null : v)),
  })
  .superRefine((v, ctx) => {
    if (!ehCategoriaDoTipo(v.tipo, v.categoria)) {
      ctx.addIssue({ code: 'custom', path: ['categoria'], message: 'Escolha uma categoria.' });
    }
    if (v.tipo === 'receita' && typeof v.etapaId === 'string') {
      ctx.addIssue({ code: 'custom', path: ['etapaId'], message: 'Receita não tem etapa.' });
    }
  });

export type CampoDoLancamento = keyof z.input<typeof lancamentoSchema>;
export type ErrosDoLancamento = Partial<Record<CampoDoLancamento, string>>;

export interface LancamentoLido {
  tipo: TipoDeLancamento;
  categoria: Categoria;
  valorCentavos: number;
  data: string;
  descricao: string | null;
  /** undefined: o formulário não mandou o campo, a etapa fica como está. */
  etapaId?: string | null;
}

/** Lê o formulário do lançamento. A obra e a empresa não vêm daqui. */
export function lerFormularioDeLancamento(
  form: FormData,
): { ok: true; lancamento: LancamentoLido } | { ok: false; erros: ErrosDoLancamento } {
  const r = lancamentoSchema.safeParse({
    tipo: form.get('tipo'),
    categoria: form.get('categoria') ?? '',
    valorCentavos: form.get('valorCentavos') ?? '',
    data: form.get('data'),
    descricao: form.get('descricao'),
    etapaId: form.get('etapaId'),
  });
  if (!r.success) {
    const erros: ErrosDoLancamento = {};
    for (const issue of r.error.issues) {
      const campo = issue.path[0] as CampoDoLancamento | undefined;
      if (campo && !erros[campo]) erros[campo] = issue.message;
    }
    return { ok: false, erros };
  }
  const { tipo, categoria, valorCentavos, data, descricao, etapaId } = r.data;
  // O superRefine já garantiu que a categoria é do tipo.
  return {
    ok: true,
    lancamento: {
      tipo,
      categoria: categoria as Categoria,
      valorCentavos,
      data,
      descricao,
      ...(etapaId !== undefined && { etapaId }),
    },
  };
}
