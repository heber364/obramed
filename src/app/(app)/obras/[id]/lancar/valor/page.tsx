import { exigirObraEditavel } from '@/app/planos/so-consulta';
import { redirect } from 'next/navigation';
import { ehCategoriaDoTipo, ehTipoDeLancamento, rotuloDaCategoria } from '@/dominio/regras/lancamentos';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { buscarObraAtiva } from '../../buscar-obra';
import { carregarCampoDaEtapa } from './carregar-etapa';
import { FormularioDeValor } from './formulario-valor';

// Toque 3: o valor. Tipo e categoria vêm da URL e são conferidos aqui e de
// novo no servidor ao salvar.

export default async function ValorDoLancamento({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; categoria?: string }>;
}) {
  const { id } = await params;
  const obra = await buscarObraAtiva(id);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  const { tipo, categoria } = await searchParams;
  if (!ehTipoDeLancamento(tipo) || !ehCategoriaDoTipo(tipo, categoria)) {
    redirect(`/obras/${obra.id}/lancar${tipo === 'receita' ? '?tipo=receita' : ''}`);
  }

  return (
    <FormularioDeValor
      obraId={obra.id}
      tipo={tipo}
      categoria={categoria}
      rotuloDaCategoria={rotuloDaCategoria(tipo, categoria)}
      hoje={hojeEmSaoPaulo()}
      etapa={tipo === 'despesa' ? await carregarCampoDaEtapa(obra.id) : undefined}
    />
  );
}
