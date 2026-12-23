import { carregarEdicao } from '@/app/(app)/obras/[id]/lancar/load-screens';
import { FolhaDoLancar } from '@/app/(app)/obras/[id]/lancar/entry-sheet';
import { tituloDaFolha } from '@/app/(app)/obras/[id]/lancar/sheet-format';
import { FormularioDeValor } from '@/app/(app)/obras/[id]/lancar/valor/amount-form';
import { exigirObraEditavel } from '@/app/plans/read-only';

// Editar um lançamento na folha do Lançar: o mesmo componente do lançamento
// novo, já no passo do valor, com tudo preenchido (decisão de 20/12 na issue).

export default async function FolhaDaEdicao({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id, lancamentoId } = await params;
  const { obra, props } = await carregarEdicao(id, lancamentoId, await searchParams);
  await exigirObraEditavel(obra.id);
  return (
    <FolhaDoLancar titulo={tituloDaFolha('editar', props.tipo)} sub={obra.nome} alta>
      <FormularioDeValor {...props} />
    </FolhaDoLancar>
  );
}
