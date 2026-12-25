import { carregarPessoa } from '../load';
import { FormularioDaPessoa } from '../person-form';
import { lerOrigem } from '../crew-helpers';

export default async function EditarPessoa({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; pessoaId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id, pessoaId } = await params;
  const { obra, pessoa } = await carregarPessoa(id, pessoaId);
  return (
    <FormularioDaPessoa
      obraId={obra.id}
      obraNome={obra.name}
      de={lerOrigem((await searchParams).de)}
      pessoa={{ id: pessoa.id, nome: pessoa.name, funcao: pessoa.jobTitle }}
    />
  );
}
