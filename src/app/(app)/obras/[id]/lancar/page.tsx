import { exigirObraEditavel } from '@/app/planos/so-consulta';
import Link from 'next/link';
import { IconeFechar } from '@/app/icones';
import { buscarObraAtiva } from '../buscar-obra';
import { carregarLancamento } from '../financeiro/carregar';
import { EscolhaDeCategoria } from './escolha-de-categoria';

// Toques 1 e 2: tipo e categoria. Tocar na categoria já abre o valor.
// Com ?editar=<id>, a mesma tela troca a categoria de um lançamento salvo e
// volta para a edição dele. O lançamento é conferido na empresa da sessão.

export default async function Lancar({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; editar?: string }>;
}) {
  const { id } = await params;
  const { tipo, editar } = await searchParams;
  const { obra, lancamento } = editar
    ? await carregarLancamento(id, editar)
    : { obra: await buscarObraAtiva(id), lancamento: undefined };
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);

  const fechar = lancamento
    ? `/obras/${obra.id}/financeiro/${lancamento.id}/editar`
    : `/obras/${obra.id}/financeiro`;
  const destino = lancamento
    ? `/obras/${obra.id}/financeiro/${lancamento.id}/editar`
    : `/obras/${obra.id}/lancar/valor`;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{lancamento ? 'Trocar categoria' : 'Lançar'}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
        <Link
          className="botao-icone"
          href={fechar}
          aria-label={lancamento ? 'Voltar sem trocar' : 'Fechar sem salvar'}
        >
          <IconeFechar />
        </Link>
      </header>
      <EscolhaDeCategoria destino={destino} tipoInicial={tipo === 'receita' ? 'receita' : 'despesa'} />
    </main>
  );
}
