// Qual aba da barra fica marcada, lida do endereço (issue 128). A barra mora
// no layout da obra e só aparece nas cinco telas que sempre a tiveram:
// Início, Financeiro, Diário, Avanço e Fotos (que marca o Início). Nas outras
// telas da obra (editar, equipe, relatório...) ela não aparece.

export type TelaDaObra = 'inicio' | 'financeiro' | 'diario' | 'avanco';

const TELAS: Record<string, TelaDaObra> = {
  financeiro: 'financeiro',
  diario: 'diario',
  avanco: 'avanco',
  fotos: 'inicio',
};

/**
 * Recebe os segmentos abaixo de /obras/[id] (useSelectedLayoutSegments) e
 * devolve a aba marcada, ou null quando a barra não aparece. Os segmentos
 * internos do Next (__PAGE__, __DEFAULT__) e os grupos entre parênteses não
 * contam.
 */
export function telaDaObra(segmentos: readonly string[] | null): TelaDaObra | null {
  if (!segmentos) return null;
  const caminho = segmentos.filter((s) => !s.startsWith('__') && !(s.startsWith('(') && s.endsWith(')')));
  if (caminho.length === 0) return 'inicio';
  if (caminho.length > 1) return null;
  const [tela] = caminho;
  return tela && Object.hasOwn(TELAS, tela) ? TELAS[tela]! : null;
}
