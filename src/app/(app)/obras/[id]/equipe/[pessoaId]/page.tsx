import { carregarPessoa } from '../carregar';
import { FormularioDaPessoa } from '../formulario-da-pessoa';
import { lerOrigem } from '../textos';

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
      obraNome={obra.nome}
      de={lerOrigem((await searchParams).de)}
      pessoa={{ id: pessoa.id, nome: pessoa.nome, funcao: pessoa.funcao }}
    />
  );
}
