import type { TipoDeLancamento } from '@/dominio/entidades';
import { formatarReais } from '@/lib/dinheiro';

// Aviso de descarte da folha do Lançar (página 16 do canvas, texto aprovado
// pelo Héber em 20/12): aparece quando a pessoa mudou algo e fecha a folha
// pelo ✕, arrastando, tocando no fundo, com Esc ou pelo voltar.

export const TITULO_DO_DESCARTE = 'Descartar este lançamento?';
export const CONTINUAR_LANCANDO = 'Continuar lançando';
export const DESCARTAR = 'Descartar';

export function textoDoDescarte({
  tipo,
  centavos,
  editando,
}: {
  tipo: TipoDeLancamento;
  centavos: number;
  editando: boolean;
}): string {
  const nome = tipo === 'receita' ? 'receita' : 'despesa';
  if (editando)
    return `A alteração nesta ${nome} ainda não foi salva. Se descartar, ela continua como estava.`;
  const valor = centavos > 0 ? ` de R$ ${formatarReais(centavos)}` : '';
  return `A ${nome}${valor} ainda não foi salva. Se descartar, ela não entra na obra.`;
}

/** Título da folha: o mesmo da página própria de cada passo. */
export function tituloDaFolha(passo: 'categoria' | 'trocar' | 'valor' | 'editar', tipo?: TipoDeLancamento) {
  if (passo === 'trocar') return 'Trocar categoria';
  if (passo === 'editar') return `Editar ${tipo === 'receita' ? 'receita' : 'despesa'}`;
  return 'Lançar';
}
