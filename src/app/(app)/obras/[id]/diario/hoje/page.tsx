import { exigirObraEditavel } from '@/app/planos/so-consulta';
import { hojeEmSaoPaulo } from '@/lib/datas';
import { carregarFormularioDoDia } from '../carregar';
import { FormularioDoDia } from '../formulario-do-dia';
import { diaDaLinha } from '../textos';

/** Atalho da tela inicial: o dia de hoje, novo ou já preenchido para editar. */
export default async function DiaDeHoje({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const hoje = hojeEmSaoPaulo();
  const { obra, registro, equipe, fotos } = await carregarFormularioDoDia(id, hoje);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  return (
    <FormularioDoDia
      obraId={obra.id}
      obraNome={obra.nome}
      hoje={hoje}
      equipe={equipe}
      fotos={fotos}
      {...(registro && { edicao: diaDaLinha(registro) })}
    />
  );
}
