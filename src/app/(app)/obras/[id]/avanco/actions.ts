'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireSession } from '@/auth/require-session';
import {
  updateStageProgress,
  createStagesFromTemplate,
  saveStagesOfActiveProject,
  type ListResult,
} from '@/domain/rules/stages';
import { dados } from '@/infra/data';
import { progress as T } from '@/i18n/pt-BR/progress';
import { lerFormularioDeAndamento, lerFormularioDeEtapas, type ErroDaEtapa } from './validation';

// Ações do avanço físico (issue #16). Mesmo padrão das outras features:
// 1. requireSession()  2. validar com zod  3. ler/gravar só por
// dados().naEmpresa(sessao, ...). O id da obra vem do formulário, mas o
// repositório só aceita obra e etapa da empresa da sessão.

const idSchema = z.uuid();
const SEM_OBRA = T.errors.noProject;
const MUDOU = T.errors.changedMeanwhile;
const SUMIU = T.errors.noStage;

function atualizarTelas(obraId: string) {
  revalidatePath(`/obras/${obraId}`, 'layout');
}

export interface EstadoDasEtapas {
  /** Mensagem geral, no aviso do topo ou da barra da soma. */
  erro?: string;
  /** Erros por linha e campo. */
  erros?: ErroDaEtapa[];
}

function erroDaLista(r: Exclude<ListResult, { ok: true }>): EstadoDasEtapas {
  if (r.reason === 'lista') return { erro: r.notice };
  if (r.reason === 'mudou') return { erro: MUDOU };
  if (r.reason === 'ja_tem_etapas') return { erro: T.errors.alreadyHasStages };
  if (r.reason === 'so_no_pro') return { erro: T.errors.onlyPro };
  return { erro: SEM_OBRA };
}

export async function salvarEtapas(_anterior: EstadoDasEtapas, form: FormData): Promise<EstadoDasEtapas> {
  const sessao = await requireSession();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: SEM_OBRA };
  const lido = lerFormularioDeEtapas(form);
  if (!lido.ok) return { erro: lido.erros[0]?.mensagem ?? T.errors.checkStages, erros: lido.erros };

  const r = await dados().forCompany(sessao, (repos) =>
    saveStagesOfActiveProject(repos, obraId.data, lido.lista),
  );
  if (!r.ok) return erroDaLista(r);

  atualizarTelas(obraId.data);
  redirect(`/obras/${obraId.data}/avanco?salvas=1`);
}

/** "Usar estas etapas" na prévia do modelo de casa térrea. */
export async function usarModeloDeCasaTerrea(
  _anterior: EstadoDasEtapas,
  form: FormData,
): Promise<EstadoDasEtapas> {
  const sessao = await requireSession();
  const obraId = idSchema.safeParse(form.get('obraId'));
  if (!obraId.success) return { erro: SEM_OBRA };

  const r = await dados().forCompany(sessao, (repos) => createStagesFromTemplate(repos, obraId.data));
  // Um segundo toque (ou outra pessoa antes) não duplica: volta para o avanço.
  if (!r.ok && r.reason !== 'ja_tem_etapas') return erroDaLista(r);

  atualizarTelas(obraId.data);
  redirect(`/obras/${obraId.data}/avanco${r.ok ? `?criadas=${r.stages.length}` : ''}`);
}

export interface EstadoDoAndamento {
  erro?: string;
  /** Falha ao gravar: a etapa continua como estava e a pessoa pode tentar de novo. */
  falhou?: boolean;
  /**
   * Alguém mudou a etapa depois que a folha abriu. Nada foi gravado; a tela
   * mostra o valor novo e quem mudou.
   */
  mudouAntes?: { percentual: number; porNome: string | null };
}

const FALHOU = T.errors.saveFailed;

/** Botão "Salvar" da folha de atualizar uma etapa. */
export async function atualizarAndamento(
  _anterior: EstadoDoAndamento,
  form: FormData,
): Promise<EstadoDoAndamento> {
  const sessao = await requireSession();
  const lido = lerFormularioDeAndamento(form);
  if (!lido) return { erro: FALHOU, falhou: true };

  let resultado: Awaited<ReturnType<typeof updateStageProgress>>;
  try {
    resultado = await dados().forCompany(sessao, (repos) =>
      updateStageProgress(repos, lido.etapaId, lido.percentual, lido.esperado),
    );
  } catch {
    // A folha continua aberta com o valor escolhido. Nada de dado no log.
    return { erro: FALHOU, falhou: true };
  }
  if (!resultado) return { erro: SUMIU };
  const { status: situacao, stage: etapa } = resultado;
  if (situacao === 'mudou_antes') {
    return { mudouAntes: { percentual: etapa.percentComplete, porNome: etapa.updatedByName } };
  }

  atualizarTelas(etapa.projectId);
  // O aviso "Revestimentos em 60%. A obra está em 63%." lê os valores do banco
  // pelo id da etapa; a URL não carrega valor nenhum.
  redirect(`/obras/${etapa.projectId}/avanco${situacao === 'salvo' ? `?atualizada=${etapa.id}` : ''}`);
}
