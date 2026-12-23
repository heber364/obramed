import { z } from 'zod';
import type { NovaPessoaDaEquipe } from '@/domain/entities';
import { FUNCAO_MAXIMO, FUNCOES_SUGERIDAS, NOME_MAXIMO } from '@/domain/rules/crew';
import { team as T } from '@/i18n/pt-BR/team';

// Formulário "Nova pessoa" da equipe (#73, telas D2-pessoa e D2-pessoa-erro).
// O banco confere de novo o tamanho; aqui ficam as mensagens da tela. A função
// vem de um chip; "outra" usa o campo "Qual função?".

export const FUNCAO_OUTRA = 'outra';

export const MENSAGENS_DA_PESSOA = {
  nome: T.validation.name,
  nomeLongo: T.validation.nameTooLong(NOME_MAXIMO),
  funcao: T.validation.role,
  funcaoOutra: T.validation.otherRole,
  funcaoLonga: T.validation.roleTooLong(FUNCAO_MAXIMO),
  /** O aviso no topo da folha quando falta só o nome. */
  faltaNome: T.validation.missingName,
} as const;

const sugeridas: readonly string[] = FUNCOES_SUGERIDAS;

export const pessoaSchema = z
  .object({
    nome: z.string().trim().min(1, MENSAGENS_DA_PESSOA.nome).max(NOME_MAXIMO, MENSAGENS_DA_PESSOA.nomeLongo),
    funcao: z.string().refine((f) => f === FUNCAO_OUTRA || sugeridas.includes(f), MENSAGENS_DA_PESSOA.funcao),
    funcaoOutra: z.string().trim().max(FUNCAO_MAXIMO, MENSAGENS_DA_PESSOA.funcaoLonga),
  })
  .superRefine((v, ctx) => {
    if (v.funcao === FUNCAO_OUTRA && v.funcaoOutra === '')
      ctx.addIssue({ code: 'custom', path: ['funcaoOutra'], message: MENSAGENS_DA_PESSOA.funcaoOutra });
  })
  .transform((v): NovaPessoaDaEquipe => ({
    nome: v.nome,
    funcao: v.funcao === FUNCAO_OUTRA ? v.funcaoOutra : v.funcao,
  }));

export type CampoDaPessoa = 'nome' | 'funcao' | 'funcaoOutra';
export type ErrosDaPessoa = Partial<Record<CampoDaPessoa, string>>;

/** Lê o formulário da pessoa. A empresa não vem daqui. */
export function lerFormularioDaPessoa(
  form: FormData,
): { ok: true; pessoa: NovaPessoaDaEquipe } | { ok: false; erros: ErrosDaPessoa } {
  const texto = (campo: string) => {
    const v = form.get(campo);
    return typeof v === 'string' ? v : '';
  };
  const r = pessoaSchema.safeParse({
    nome: texto('nome'),
    funcao: texto('funcao'),
    funcaoOutra: texto('funcao_outra'),
  });
  if (r.success) return { ok: true, pessoa: r.data };
  const erros: ErrosDaPessoa = {};
  for (const issue of r.error.issues) {
    const campo = issue.path[0] as CampoDaPessoa | undefined;
    if (campo && !erros[campo]) erros[campo] = issue.message;
  }
  return { ok: false, erros };
}

/** Para a tela abrir "Editar": a função cadastrada vira chip, ou "outra" com o texto. */
export function funcaoNaTela(funcao: string): { funcao: string; funcaoOutra: string } {
  return sugeridas.includes(funcao)
    ? { funcao, funcaoOutra: '' }
    : { funcao: FUNCAO_OUTRA, funcaoOutra: funcao };
}
