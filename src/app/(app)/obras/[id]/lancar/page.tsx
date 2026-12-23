import Link from 'next/link';
import { IconeFechar } from '@/app/icons';
import { exigirObraEditavel } from '@/app/plans/read-only';
import { money as T } from '@/i18n/pt-BR/money';
import { carregarEscolha } from './load-screens';
import { EscolhaDeCategoria } from './category-picker';

// Toques 1 e 2: tipo e categoria. Tocar na categoria já abre o valor.
// Com ?editar=<id>, a mesma tela troca a categoria de um lançamento salvo e
// volta para a edição dele. O lançamento é conferido na empresa da sessão.
// Esta é a página própria (link salvo, recarregar); tocando no Lançar, a mesma
// tela abre numa folha (@folha/(.)lancar).

export default async function Lancar({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tipo?: string; editar?: string }>;
}) {
  const { id } = await params;
  const { obra, lancamento, destino, fechar, tipoInicial } = await carregarEscolha(id, await searchParams);
  // Obra só para consulta no Grátis (#75): esta tela só serve para mudar.
  await exigirObraEditavel(obra.id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{lancamento ? T.flow.changeCategoryTitle : T.flow.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
        <Link
          className="botao-icone"
          href={fechar}
          aria-label={lancamento ? T.flow.backWithoutChanging : T.flow.closeWithoutSaving}
        >
          <IconeFechar />
        </Link>
      </header>
      <EscolhaDeCategoria destino={destino} tipoInicial={tipoInicial} />
    </main>
  );
}
