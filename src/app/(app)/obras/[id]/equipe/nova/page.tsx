import { carregarEquipe } from '../load';
import { FormularioDaPessoa } from '../person-form';
import { avisoDaEquipe, lerOrigem } from '../crew-helpers';

export default async function NovaPessoa({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const busca = await searchParams;
  const { obra } = await carregarEquipe(id);
  const aviso = avisoDaEquipe(busca);
  return (
    <FormularioDaPessoa
      obraId={obra.id}
      obraNome={obra.name}
      de={lerOrigem(busca.de)}
      {...(aviso && { aviso })}
    />
  );
}
