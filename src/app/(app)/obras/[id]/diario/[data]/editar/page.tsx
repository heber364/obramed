import { hojeEmSaoPaulo } from '@/lib/datas';
import { carregarDiaRegistrado } from '../../carregar';
import { FormularioDoDia } from '../../formulario-do-dia';
import { diaDaLinha } from '../../textos';

export default async function EditarDia({ params }: { params: Promise<{ id: string; data: string }> }) {
  const { id, data } = await params;
  const { obra, registro } = await carregarDiaRegistrado(id, data);
  return (
    <FormularioDoDia
      obraId={obra.id}
      obraNome={obra.nome}
      hoje={hojeEmSaoPaulo()}
      edicao={diaDaLinha(registro)}
    />
  );
}
