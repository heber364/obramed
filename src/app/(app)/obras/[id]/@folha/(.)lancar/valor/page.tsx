import { carregarValor } from '@/app/(app)/obras/[id]/lancar/load-screens';
import { FolhaDoLancar } from '@/app/(app)/obras/[id]/lancar/entry-sheet';
import { tituloDaFolha } from '@/app/(app)/obras/[id]/lancar/sheet-format';
import { FormularioDeValor } from '@/app/(app)/obras/[id]/lancar/valor/amount-form';
import { exigirObraEditavel } from '@/app/plans/read-only';

// Folha do Lançar, passo 2 (o valor), aberta na própria tela.

export default async function FolhaDoValor({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id } = await params;
  const { obra, props } = await carregarValor(id, await searchParams);
  await exigirObraEditavel(obra.id);
  return (
    <FolhaDoLancar titulo={tituloDaFolha('valor')} sub={obra.nome} alta>
      <FormularioDeValor {...props} />
    </FolhaDoLancar>
  );
}
