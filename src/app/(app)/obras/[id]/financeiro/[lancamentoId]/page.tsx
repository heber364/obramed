import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeOk, IconeVoltar } from '@/app/icons';
import { rotuloDaCategoria } from '@/domain/rules/entries';
import { formatarData, mesDe } from '@/lib/dates';
import { formatarReais } from '@/lib/money';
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
  const categoria = rotuloDaCategoria(l.tipo, l.categoria);
  const tipo = nomeDoTipo(l);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={`/obras/${obra.id}/financeiro?mes=${mesDe(l.data)}`}
          aria-label={T.detail.backAria}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{tipo}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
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
          <p className={`valor-saida${l.tipo === 'receita' ? ' valor-saida--entrada' : ''}`}>
            <span aria-hidden="true">{l.tipo === 'receita' ? '+' : '−'}</span>
            <span className="so-leitor">{T.detail.amountOf(tipo)} </span>
            <span className="card__cifrao">{T.currency}</span>
            {formatarReais(l.valorCentavos)}
          </p>
          <p className="chip-escolhido">
            <IconeDaCategoria categoria={l.categoria} />
            <span>{categoria}</span>
          </p>
        </div>

        <dl className="dados">
          <div>
            <dt>{T.detail.date}</dt>
            <dd>{formatarData(l.data)}</dd>
          </div>
          <div>
            <dt>{T.detail.description}</dt>
            <dd>{l.descricao ?? T.detail.noDescription}</dd>
          </div>
          <div>
            <dt>{T.detail.loggedBy}</dt>
            <dd>{quemEQuando(l.criadoPorNome, l.criadoEm)}</dd>
          </div>
          <div>
            <dt>{T.detail.lastChange}</dt>
            <dd>{l.alteradoEm ? quemEQuando(l.alteradoPorNome, l.alteradoEm) : T.detail.none}</dd>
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
            <ExcluirLancamento id={l.id} tipo={l.tipo} resumo={resumoDoLancamento(l)} />
          </section>
        )}
      </div>
    </main>
  );
}
