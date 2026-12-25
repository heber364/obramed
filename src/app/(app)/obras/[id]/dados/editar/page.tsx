import { exigirObraEditavel } from '@/app/plans/read-only';
import { formatReais } from '@/lib/money';
import { FormularioDeObra } from '../../../project-form';
import { buscarObraAtiva } from '../../find-project';

export default async function EditarObra({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const obra = await buscarObraAtiva(id);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  return (
    <FormularioDeObra
      modo="editar"
      obraId={obra.id}
      valoresIniciais={{
        nome: obra.name,
        inicio: obra.startDate ?? '',
        endereco: obra.address ?? '',
        valorPrevisto: obra.plannedValueCents ? formatReais(obra.plannedValueCents) : '',
      }}
    />
  );
}
