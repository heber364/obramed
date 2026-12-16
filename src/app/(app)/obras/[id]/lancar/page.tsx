import Link from 'next/link';
import { IconeFechar } from '@/app/icones';
import { buscarObraAtiva } from '../buscar-obra';
import { EscolhaDeCategoria } from './escolha-de-categoria';

// Toques 1 e 2: tipo e categoria. Tocar na categoria já abre o valor.

export default async function Lancar({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string }>;
}) {
  const { id } = await params;
  const obra = await buscarObraAtiva(id);
  const { tipo } = await searchParams;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>Lançar</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
        <Link className="botao-icone" href={`/obras/${obra.id}/dinheiro`} aria-label="Fechar sem salvar">
          <IconeFechar />
        </Link>
      </header>
      <EscolhaDeCategoria obraId={obra.id} tipoInicial={tipo === 'receita' ? 'receita' : 'despesa'} />
    </main>
  );
}
