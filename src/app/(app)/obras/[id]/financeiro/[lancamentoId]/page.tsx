import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeOk, IconeVoltar } from '@/app/icons';
import { categoryLabel } from '@/domain/rules/entries';
import { formatDate, monthOf } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { money as T } from '@/i18n/pt-BR/money';
import { IconeDaCategoria } from '../../category-icon';
import { carregarLancamento } from '../load';
import { nomeDoTipo, quemEQuando, resumoDoLancamento } from '../entry-format';
import { ExcluirLancamento } from './delete-entry';

// Detalhe do lançamento (issue #12). O comprovante entra depois da feature 3.

export default async function DetalheDoLancamento({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ salvo?: string }>;
}) {
  const { id, lancamentoId } = await params;
  const { obra, lancamento: l } = await carregarLancamento(id, lancamentoId);
  const { salvo } = await searchParams;
  const soConsulta = await obraEstaSoConsulta(obra.id);
  const categoria = categoryLabel(l.type, l.category);
  const tipo = nomeDoTipo(l);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={`/obras/${obra.id}/financeiro?mes=${monthOf(l.date)}`}
          aria-label={T.detail.backAria}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{tipo}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.name}</p>
        </div>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {salvo === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.detail.changeSaved}</p>
          </div>
        )}

        <div className="pilha pilha--estreita">
          <p className={`valor-saida${l.type === 'receita' ? ' valor-saida--entrada' : ''}`}>
            <span aria-hidden="true">{l.type === 'receita' ? '+' : '−'}</span>
            <span className="so-leitor">{T.detail.amountOf(tipo)} </span>
            <span className="card__cifrao">{T.currency}</span>
            {formatReais(l.amountCents)}
          </p>
          <p className="chip-escolhido">
            <IconeDaCategoria categoria={l.category} />
            <span>{categoria}</span>
          </p>
        </div>

        <dl className="dados">
          <div>
            <dt>{T.detail.date}</dt>
            <dd>{formatDate(l.date)}</dd>
          </div>
          <div>
            <dt>{T.detail.description}</dt>
            <dd>{l.description ?? T.detail.noDescription}</dd>
          </div>
          <div>
            <dt>{T.detail.loggedBy}</dt>
            <dd>{quemEQuando(l.createdByName, l.createdAt)}</dd>
          </div>
          <div>
            <dt>{T.detail.lastChange}</dt>
            <dd>{l.updatedAt ? quemEQuando(l.updatedByName, l.updatedAt) : T.detail.none}</dd>
          </div>
        </dl>

        <LinkDeEditar
          soConsulta={soConsulta}
          className="botao botao--secundario"
          href={`/obras/${obra.id}/financeiro/${l.id}/editar`}
        >
          {T.detail.edit}
        </LinkDeEditar>

        {!soConsulta && (
          <section className="zona-perigo" aria-labelledby="excluir-titulo">
            <h2 id="excluir-titulo">{T.detail.deleteTitle(tipo.toLowerCase())}</h2>
            <p>{T.detail.deleteHint}</p>
            <ExcluirLancamento id={l.id} tipo={l.type} resumo={resumoDoLancamento(l)} />
          </section>
        )}
      </div>
    </main>
  );
}
