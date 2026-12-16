import Link from 'next/link';
import { IconeVoltar } from '@/app/icones';
import { carregarAvanco } from '../carregar';
import { EditorDeEtapas } from './editor-de-etapas';

// Editar etapas (issue #16): nome, ordem e peso. "Criar do zero" também abre
// esta tela, com uma linha vazia.

export default async function EditarEtapas({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { obra, etapas } = await carregarAvanco(id, undefined, undefined);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}/avanco`} aria-label="Voltar para o avanço">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Etapas</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
      </header>

      <EditorDeEtapas
        obraId={obra.id}
        etapas={etapas.map((e) => ({
          id: e.id,
          nome: e.nome,
          peso: e.peso,
          percentualConcluido: e.percentualConcluido,
        }))}
      />
    </main>
  );
}
