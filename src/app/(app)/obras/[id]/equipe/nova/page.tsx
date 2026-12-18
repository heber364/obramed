import { carregarEquipe } from '../carregar';
import { FormularioDaPessoa } from '../formulario-da-pessoa';
import { avisoDaEquipe, lerOrigem } from '../textos';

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
      obraNome={obra.nome}
      de={lerOrigem(busca.de)}
      {...(aviso && { aviso })}
    />
  );
}
