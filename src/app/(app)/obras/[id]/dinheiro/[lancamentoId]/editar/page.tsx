import { exigirObraEditavel } from '@/app/planos/so-consulta';
import { ehCategoriaDoTipo, ehTipoDeLancamento, rotuloDaCategoria } from '@/dominio/regras/lancamentos';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { carregarCampoDaEtapa } from '../../../lancar/valor/carregar-etapa';
import { FormularioDeValor } from '../../../lancar/valor/formulario-valor';
import { carregarLancamento } from '../../carregar';

// Editar reabre a tela do valor já preenchida. Quem toca em "trocar" escolhe
// outra categoria na tela de lançar e volta para cá com ?tipo=&categoria=.
// Tipo e categoria da URL valem só se forem um par válido; o servidor confere
// de novo ao salvar.

export default async function EditarLancamento({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id, lancamentoId } = await params;
  const { obra, lancamento } = await carregarLancamento(id, lancamentoId);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  const pedido = await searchParams;
  let { tipo, categoria } = lancamento;
  if (ehTipoDeLancamento(pedido.tipo) && ehCategoriaDoTipo(pedido.tipo, pedido.categoria)) {
    tipo = pedido.tipo;
    categoria = pedido.categoria;
  }

  return (
    <FormularioDeValor
      obraId={obra.id}
      tipo={tipo}
      categoria={categoria}
      rotuloDaCategoria={rotuloDaCategoria(tipo, categoria)}
      hoje={hojeEmSaoPaulo()}
      etapa={tipo === 'despesa' ? await carregarCampoDaEtapa(obra.id, lancamento) : undefined}
      edicao={{
        id: lancamento.id,
        valorCentavos: lancamento.valorCentavos,
        data: lancamento.data,
        descricao: lancamento.descricao,
      }}
    />
  );
}
