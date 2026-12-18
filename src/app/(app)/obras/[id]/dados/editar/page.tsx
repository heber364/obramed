import { exigirObraEditavel } from '@/app/planos/so-consulta';
import { formatarReais } from '@/lib/dinheiro';
import { FormularioDeObra } from '../../../formulario-obra';
import { buscarObraAtiva } from '../../buscar-obra';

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
        nome: obra.nome,
        inicio: obra.inicio ?? '',
        endereco: obra.endereco ?? '',
        valorPrevisto: obra.valorPrevistoCentavos ? formatarReais(obra.valorPrevistoCentavos) : '',
      }}
    />
  );
}
