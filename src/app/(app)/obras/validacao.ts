import { z } from 'zod';
import { ehDataValida } from '@/lib/datas';
import { reaisParaCentavos } from '@/lib/dinheiro';

// Campo opcional: vazio vira null.
const opcional = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

export const novaObraSchema = z.object({
  nome: z.string().trim().min(1, 'Informe o nome da obra.').max(200, 'Use até 200 letras no nome.'),
  inicio: z.string().trim().refine(ehDataValida, 'Escolha uma data válida.'),
  endereco: z.preprocess(opcional, z.string().trim().max(200, 'Use até 200 letras no endereço.').nullable()),
  valorPrevisto: z.preprocess(
    opcional,
    z
      .string()
      .transform((texto, ctx) => {
        const centavos = reaisParaCentavos(texto);
        if (centavos === undefined) {
          ctx.addIssue({ code: 'custom', message: 'Use só números, como 250.000,00.' });
          return z.NEVER;
        }
        if (centavos <= 0) {
          ctx.addIssue({ code: 'custom', message: 'Informe um valor maior que zero ou deixe em branco.' });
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
