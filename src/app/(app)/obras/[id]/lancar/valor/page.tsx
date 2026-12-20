import { exigirObraEditavel } from '@/app/planos/so-consulta';
import { carregarValor } from '../carregar-telas';
import { FormularioDeValor } from './formulario-valor';

// Toque 3: o valor. Tipo e categoria vêm da URL e são conferidos aqui e de
// novo no servidor ao salvar. Página própria; na folha, @folha/(.)lancar/valor.

export default async function ValorDoLancamento({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id } = await params;
  const { obra, props } = await carregarValor(id, await searchParams);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  return <FormularioDeValor {...props} />;
}
