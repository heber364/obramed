import type { AcaoDoPlano } from '@/dominio/regras/meu-plano';
import { DIAS_DE_TESTE, FOTOS_POR_OBRA_NO_FREE, OBRAS_ATIVAS_NO_FREE } from '@/dominio/regras/planos';

// Textos do convite do Pro (marketing nas issues #76 e #79, telas na #75).
// Os números vêm das constantes do domínio, para mudarem num lugar só.

export type MotivoDoConvite = 'obras' | 'fotos' | 'etapas' | 'pesos' | 'pdf' | 'despesa-por-etapa';

export interface TextoDoConvite {
  titulo: string;
  texto: string;
  /** Mostrado a quem não pode assinar (admin e membro), no lugar dos botões. */
  semPermissao: string;
}

const PECA_AO_RESPONSAVEL = 'Para usar esta função, peça ao responsável pela conta para assinar o Pro.';

export const CONVITES: Record<MotivoDoConvite, TextoDoConvite> = {
  obras: {
    titulo: `Você já tem ${OBRAS_ATIVAS_NO_FREE} obras ativas`,
    texto: `No plano grátis dá para ter até ${OBRAS_ATIVAS_NO_FREE} obras ao mesmo tempo. No Pro você toca quantas obras quiser, sem pagar a mais por obra.`,
    semPermissao: 'Para criar mais obras, peça ao responsável pela conta para assinar o Pro.',
  },
  fotos: {
    titulo: `Esta obra chegou a ${FOTOS_POR_OBRA_NO_FREE} fotos`,
    texto: `No plano grátis cada obra guarda até ${FOTOS_POR_OBRA_NO_FREE} fotos. No Pro você continua registrando o dia a dia com fotos, sem esse limite.`,
    semPermissao: 'Para subir mais fotos, peça ao responsável pela conta para assinar o Pro.',
  },
  etapas: {
    titulo: 'Monte as etapas do seu jeito no Pro',
    texto:
      'No plano grátis a obra usa a lista padrão de etapas. No Pro você inclui, renomeia, tira e muda a ordem das etapas, para a lista ficar igual à sua obra.',
    semPermissao: PECA_AO_RESPONSAVEL,
  },
  pesos: {
    titulo: 'Defina o peso de cada etapa no Pro',
    texto:
      'No plano grátis o % da obra usa os pesos do modelo padrão. No Pro você decide quanto cada etapa vale no % da obra, para ele mostrar o andamento como você mede.',
    semPermissao: PECA_AO_RESPONSAVEL,
  },
  // Issue 105: título do marketing, texto do design, os dois aprovados pelo Héber em 18/12.
  'despesa-por-etapa': {
    titulo: 'Saiba quanto você investiu em cada etapa com o Pro',
    texto:
      'No plano grátis a despesa fica só com a categoria. No Pro você liga cada despesa a uma etapa da obra e vê no relatório quanto foi gasto em cada uma.',
    semPermissao: PECA_AO_RESPONSAVEL,
  },
  // Texto provisório do dev (#74): o marketing ainda vai escrever o deste convite.
  pdf: {
    titulo: 'Diário da obra em PDF no Pro',
    texto:
      'No Pro você gera o diário da obra em PDF, com fotos, para guardar ou mandar a quem precisar. No plano grátis o dono da obra acompanha o diário pelo link.',
    semPermissao: PECA_AO_RESPONSAVEL,
  },
};

/** O botão principal: testar enquanto a empresa não usou o teste; depois, assinar. */
export function botaoDoConvite(testeUsado: boolean): string {
  return testeUsado ? 'Assinar o Pro' : `Testar o Pro por ${DIAS_DE_TESTE} dias`;
}

/** Faltam poucas fotos: o aviso aparece a partir daqui. */
export const AVISO_DE_FOTOS_A_PARTIR_DE = 5;

export function avisoDeFotosQueFaltam(faltam: number): string {
  return faltam === 1
    ? 'Falta 1 foto nesta obra no plano grátis.'
    : `Faltam ${faltam} fotos nesta obra no plano grátis.`;
}

export const SO_CONSULTA =
  'Esta obra está só para consulta no plano grátis. Você vê tudo, mas não pode mudar nada.';

/** Foto recusada porque a obra chegou ao limite do Grátis (servidor e tela). */
export const MENSAGEM_DE_FOTOS_DO_PLANO =
  'A obra chegou ao limite de fotos do plano grátis. As fotos que já estão continuam.';

/** Meu plano (#76). */
export const ROTA_DO_PLANO = '/plano';

/** Para onde leva o botão de Meu plano. As telas de cada ação são as da cobrança (#79). */
export function caminhoDaAcao(acao: AcaoDoPlano): string {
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
