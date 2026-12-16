import { z } from 'zod';
import type { EtapaNaLista } from '@/dominio/entidades';
import { MAXIMO_DE_ETAPAS, NOME_MAXIMO } from '@/dominio/regras/etapas';

// Formulários do avanço físico (issue #16). A obra e a empresa não vêm daqui:
// a empresa vem da sessão, e o repositório só aceita obra e etapa dela.

const percentual = (mensagem: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, mensagem)
    .transform(Number)
    .refine((v) => v <= 100, mensagem);

const etapaSchema = z.object({
  id: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.uuid().optional()),
  nome: z
    .string()
    .trim()
    .min(1, 'Dê um nome para a etapa.')
    .max(NOME_MAXIMO, `Use até ${NOME_MAXIMO} letras no nome.`),
  peso: percentual('O peso vai de 0 a 100.'),
});

export type CampoDaEtapa = 'nome' | 'peso';

export interface ErroDaEtapa {
  /** Posição da linha na lista, de 0 em diante. */
  linha: number;
  campo: CampoDaEtapa | 'lista';
  mensagem: string;
}

/**
 * Lê a lista de etapas. Cada linha manda `id` (vazio para etapa nova), `nome`
 * e `peso`, na ordem da tela; a ordem salva é a ordem dos campos.
 */
export function lerFormularioDeEtapas(
  form: FormData,
): { ok: true; lista: EtapaNaLista[] } | { ok: false; erros: ErroDaEtapa[] } {
  const ids = form.getAll('id');
  const nomes = form.getAll('nome');
  const pesos = form.getAll('peso');
  if (ids.length !== nomes.length || nomes.length !== pesos.length) {
    return { ok: false, erros: [{ linha: 0, campo: 'lista', mensagem: 'Confira as etapas.' }] };
  }
  if (nomes.length > MAXIMO_DE_ETAPAS) {
    return {
      ok: false,
      erros: [{ linha: 0, campo: 'lista', mensagem: `Use até ${MAXIMO_DE_ETAPAS} etapas.` }],
    };
  }

  const lista: EtapaNaLista[] = [];
  const erros: ErroDaEtapa[] = [];
  nomes.forEach((nome, linha) => {
    const r = etapaSchema.safeParse({ id: ids[linha], nome, peso: pesos[linha] });
    if (r.success) {
      const { id, nome: nomeLido, peso } = r.data;
      lista.push(id ? { id, nome: nomeLido, peso } : { nome: nomeLido, peso });
      return;
    }
    for (const issue of r.error.issues) {
      const campo = issue.path[0];
      erros.push({
        linha,
        campo: campo === 'nome' || campo === 'peso' ? campo : 'lista',
        mensagem: campo === 'id' ? 'Confira as etapas.' : issue.message,
      });
    }
  });
  return erros.length > 0 ? { ok: false, erros } : { ok: true, lista };
}

const andamentoSchema = z.object({
  etapaId: z.uuid(),
  percentual: percentual('Escolha de 0 a 100%.'),
  esperado: percentual('Escolha de 0 a 100%.'),
});

export interface AndamentoLido {
  etapaId: string;
  percentual: number;
  /** O valor que estava na tela quando a folha abriu. */
  esperado: number;
}

/** Lê a folha de atualizar uma etapa. */
export function lerFormularioDeAndamento(form: FormData): AndamentoLido | undefined {
  const r = andamentoSchema.safeParse({
    etapaId: form.get('etapaId'),
    percentual: form.get('percentual') ?? '',
    esperado: form.get('esperado') ?? '',
  });
  return r.success ? r.data : undefined;
}
