import { EscolhaDeCategoria } from '@/app/(app)/obras/[id]/lancar/escolha-de-categoria';
import { carregarEscolha } from '@/app/(app)/obras/[id]/lancar/carregar-telas';
import { FolhaDoLancar } from '@/app/(app)/obras/[id]/lancar/folha-do-lancar';
import { tituloDaFolha } from '@/app/(app)/obras/[id]/lancar/textos-da-folha';
import { exigirObraEditavel } from '@/app/planos/so-consulta';

// Folha do Lançar, passo 1 (tipo e categoria), aberta na própria tela.

export default async function FolhaDaCategoria({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; editar?: string }>;
}) {
  const { id } = await params;
  const { obra, lancamento, destino, tipoInicial } = await carregarEscolha(id, await searchParams);
  await exigirObraEditavel(obra.id);
  return (
    <FolhaDoLancar titulo={tituloDaFolha(lancamento ? 'trocar' : 'categoria')} sub={obra.nome}>
      <EscolhaDeCategoria destino={destino} tipoInicial={tipoInicial} />
    </FolhaDoLancar>
  );
}
