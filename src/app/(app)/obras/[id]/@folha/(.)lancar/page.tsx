import { EscolhaDeCategoria } from '@/app/(app)/obras/[id]/lancar/category-picker';
import { carregarEscolha } from '@/app/(app)/obras/[id]/lancar/load-screens';
import { FolhaDoLancar } from '@/app/(app)/obras/[id]/lancar/entry-sheet';
import { tituloDaFolha } from '@/app/(app)/obras/[id]/lancar/sheet-format';
import { exigirObraEditavel } from '@/app/plans/read-only';

// Folha do Lançar, passo 1 (tipo e categoria), aberta na própria tela.

export default async function FolhaDaCategoria({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; editar?: string }>;
}) {
  const { id } = await params;
  const { obra, lancamento, destino, tipoInicial } = await carregarEscolha(id, await searchParams);
  await exigirObraEditavel(obra.id);
  return (
    <FolhaDoLancar titulo={tituloDaFolha(lancamento ? 'trocar' : 'categoria')} sub={obra.name}>
      <EscolhaDeCategoria destino={destino} tipoInicial={tipoInicial} />
    </FolhaDoLancar>
  );
}
