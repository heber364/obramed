import { permanentRedirect } from 'next/navigation';
import { caminhoNoFinanceiro } from '../caminho-no-financeiro';

// Caminho antigo da aba (era "Dinheiro"): manda para o mesmo lugar em
// /financeiro. Uma página pega-tudo, em vez de redirects no next.config.

export default async function DinheiroVirouFinanceiro({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; resto?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, resto } = await params;
  permanentRedirect(caminhoNoFinanceiro(id, resto, await searchParams));
}
