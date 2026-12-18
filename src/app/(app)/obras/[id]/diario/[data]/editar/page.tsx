import { hojeEmSaoPaulo } from '@/lib/datas';
import { notFound } from 'next/navigation';
import { carregarFormularioDoDia } from '../../carregar';
import { FormularioDoDia } from '../../formulario-do-dia';
import { diaDaLinha } from '../../textos';

export default async function EditarDia({ params }: { params: Promise<{ id: string; data: string }> }) {
  const { id, data } = await params;
  const { obra, registro, equipe, fotos } = await carregarFormularioDoDia(id, data, { soRegistrado: true });
  if (!registro) notFound();
  return (
    <FormularioDoDia
      obraId={obra.id}
      obraNome={obra.nome}
      hoje={hojeEmSaoPaulo()}
      edicao={diaDaLinha(registro)}
      equipe={equipe}
      fotos={fotos}
    />
  );
}
