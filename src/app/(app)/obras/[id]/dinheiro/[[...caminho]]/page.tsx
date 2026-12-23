import { permanentRedirect } from 'next/navigation';
import { caminhoNoFinanceiro } from '../caminho-no-financeiro';

// Caminho antigo da aba (era "Dinheiro"): manda para o mesmo lugar em
// /financeiro. Uma página pega-tudo, em vez de redirects no next.config. O nome
// do parâmetro (caminho) não pode ser igual ao do @folha ([...resto]): o Next
// misturava os dois e a lista caía em /financeiro/dinheiro (issue 144).

export default async function DinheiroVirouFinanceiro({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; caminho?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, caminho } = await params;
  permanentRedirect(caminhoNoFinanceiro(id, caminho, await searchParams));
}
