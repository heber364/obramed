import { exigirObraEditavel } from '@/app/plans/read-only';
import { todayInSaoPaulo } from '@/lib/dates';
import { carregarFormularioDoDia } from '../load';
import { FormularioDoDia } from '../day-form';
import { diaDaLinha } from '../diary-helpers';

/** Atalho da tela inicial: o dia de hoje, novo ou já preenchido para editar. */
export default async function DiaDeHoje({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const hoje = todayInSaoPaulo();
  const { obra, registro, equipe, fotos } = await carregarFormularioDoDia(id, hoje);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);
  return (
    <FormularioDoDia
      obraId={obra.id}
      obraNome={obra.name}
      hoje={hoje}
      equipe={equipe}
      fotos={fotos}
      {...(registro && { edicao: diaDaLinha(registro) })}
    />
  );
}
