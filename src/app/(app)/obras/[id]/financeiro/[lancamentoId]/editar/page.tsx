import { exigirObraEditavel } from '@/app/plans/read-only';
import { carregarEdicao } from '../../../lancar/load-screens';
import { FormularioDeValor } from '../../../lancar/valor/amount-form';

// Editar reabre a tela do valor já preenchida (página própria; tocando em
// Editar no detalhe, a mesma tela abre na folha do Lançar).

export default async function EditarLancamento({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id, lancamentoId } = await params;
  const { obra, props } = await carregarEdicao(id, lancamentoId, await searchParams);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  return <FormularioDeValor {...props} />;
}
