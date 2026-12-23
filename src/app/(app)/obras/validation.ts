import { z } from 'zod';
import { ehDataValida } from '@/lib/dates';
import { reaisParaCentavos } from '@/lib/money';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.form.errors;

// Campo opcional: vazio vira null.
const opcional = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

export const novaObraSchema = z.object({
  nome: z.string().trim().min(1, T.nameRequired).max(200, T.nameTooLong),
  inicio: z.string().trim().refine(ehDataValida, T.invalidDate),
  endereco: z.preprocess(opcional, z.string().trim().max(200, T.addressTooLong).nullable()),
  valorPrevisto: z.preprocess(
    opcional,
    z
      .string()
      .transform((texto, ctx) => {
        const centavos = reaisParaCentavos(texto);
        if (centavos === undefined) {
          ctx.addIssue({ code: 'custom', message: T.valueFormat });
          return z.NEVER;
        }
        if (centavos <= 0) {
          ctx.addIssue({ code: 'custom', message: T.valuePositive });
          return z.NEVER;
        }
        return centavos;
      })
      .nullable(),
  ),
});

export type CampoDaObra = keyof z.input<typeof novaObraSchema>;

export type ErrosDeCampo = Partial<Record<CampoDaObra, string>>;

/** Lê o formulário. Devolve os dados prontos para o repositório ou um erro por campo. */
export function lerFormularioDeObra(form: FormData):
  | {
      ok: true;
      obra: { nome: string; inicio: string; endereco: string | null; valorPrevistoCentavos: number | null };
    }
  | { ok: false; erros: ErrosDeCampo } {
  const r = novaObraSchema.safeParse({
    nome: form.get('nome') ?? '',
    inicio: form.get('inicio') ?? '',
    endereco: form.get('endereco') ?? '',
    valorPrevisto: form.get('valorPrevisto') ?? '',
  });
  if (!r.success) {
    const erros: ErrosDeCampo = {};
    for (const issue of r.error.issues) {
      const campo = issue.path[0] as CampoDaObra | undefined;
      if (campo && !erros[campo]) erros[campo] = issue.message;
    }
    return { ok: false, erros };
  }
  const { nome, inicio, endereco, valorPrevisto } = r.data;
  return { ok: true, obra: { nome, inicio, endereco, valorPrevistoCentavos: valorPrevisto } };
}
