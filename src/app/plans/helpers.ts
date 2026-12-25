import { plans as T } from '@/i18n/pt-BR/plans';
import type { PlanAction } from '@/domain/rules/my-plan';
import { TRIAL_DAYS, PHOTOS_PER_PROJECT_ON_FREE, ACTIVE_PROJECTS_ON_FREE } from '@/domain/rules/plans';

// Pro invite and free-plan helpers (marketing in issues 76 and 79, screens in
// issue 75). The words are in src/i18n/pt-BR/plans.ts; the numbers come from
// the domain constants, so they change in one place only.

export type MotivoDoConvite = 'obras' | 'fotos' | 'etapas' | 'pesos' | 'pdf' | 'despesa-por-etapa';

export interface TextoDoConvite {
  titulo: string;
  texto: string;
  /** Mostrado a quem não pode assinar (admin e membro), no lugar dos botões. */
  semPermissao: string;
}

export const CONVITES: Record<MotivoDoConvite, TextoDoConvite> = {
  obras: {
    titulo: T.invites.projects.title(ACTIVE_PROJECTS_ON_FREE),
    texto: T.invites.projects.text(ACTIVE_PROJECTS_ON_FREE),
    semPermissao: T.invites.projects.noPermission,
  },
  fotos: {
    titulo: T.invites.photos.title(PHOTOS_PER_PROJECT_ON_FREE),
    texto: T.invites.photos.text(PHOTOS_PER_PROJECT_ON_FREE),
    semPermissao: T.invites.photos.noPermission,
  },
  etapas: {
    titulo: T.invites.stages.title,
    texto: T.invites.stages.text,
    semPermissao: T.invites.stages.noPermission,
  },
  pesos: {
    titulo: T.invites.weights.title,
    texto: T.invites.weights.text,
    semPermissao: T.invites.weights.noPermission,
  },
  // Issue 105: title from marketing, text from design, both approved by Héber on 18/12.
  'despesa-por-etapa': {
    titulo: T.invites.expenseByStage.title,
    texto: T.invites.expenseByStage.text,
    semPermissao: T.invites.expenseByStage.noPermission,
  },
  // Provisional text from the dev (issue 74): marketing still has to write this invite.
  pdf: {
    titulo: T.invites.pdf.title,
    texto: T.invites.pdf.text,
    semPermissao: T.invites.pdf.noPermission,
  },
};

/** O botão principal: testar enquanto a empresa não usou o teste; depois, assinar. */
export function botaoDoConvite(testeUsado: boolean): string {
  return testeUsado ? T.subscribePro : T.startTrial(TRIAL_DAYS);
}

/** Faltam poucas fotos: o aviso aparece a partir daqui. */
export const AVISO_DE_FOTOS_A_PARTIR_DE = 5;

export function avisoDeFotosQueFaltam(faltam: number): string {
  return T.photosLeft(faltam);
}

export const SO_CONSULTA = T.readOnly;

/** Foto recusada porque a obra chegou ao limite do Grátis (servidor e tela). */
export const MENSAGEM_DE_FOTOS_DO_PLANO = T.photoLimit;

/** Rota de Meu plano (issue 76). */
export const ROTA_DO_PLANO = '/plano';

/** Para onde leva o botão de Meu plano. As telas de cada ação são as da cobrança (#79). */
export function caminhoDaAcao(acao: PlanAction): string {
  return `${ROTA_DO_PLANO}/${acao}`;
}

/** Quantas fotos ainda cabem na obra; `null` é sem limite. Conta as que estão subindo. */
export function vagasDeFotos(limite: number | null, guardadas: number, subindo: number): number | null {
  if (limite === null) return null;
  return Math.max(0, limite - guardadas - subindo);
}

/** Quantas faltam para mostrar o aviso "Faltam N fotos"; `null` quando não é hora. */
export function fotosQueFaltamParaAvisar(limite: number | null, guardadas: number): number | null {
  if (limite === null) return null;
  const faltam = limite - guardadas;
  return faltam > 0 && faltam <= AVISO_DE_FOTOS_A_PARTIR_DE ? faltam : null;
}
