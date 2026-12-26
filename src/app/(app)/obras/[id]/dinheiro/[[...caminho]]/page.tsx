import { permanentRedirect } from 'next/navigation';
import { financePath } from '../finance-path';

// Old path of the tab (it was "Dinheiro"): sends to the same place in
// /financeiro. A catch-all page, instead of redirects in next.config. The name of
// the parameter (caminho) cannot equal the @folha one ([...resto]): Next mixed the
// two up and the list fell on /financeiro/dinheiro (issue 144).

export default async function MoneyBecameFinance({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; caminho?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, caminho: path } = await params;
  permanentRedirect(financePath(id, path, await searchParams));
}
