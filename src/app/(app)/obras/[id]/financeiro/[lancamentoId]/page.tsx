import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeOk, IconeVoltar } from '@/app/icons';
import { categoryLabel } from '@/domain/rules/entries';
import { formatDate, monthOf } from '@/lib/dates';
import { formatReais } from '@/lib/money';
import { money as T } from '@/i18n/pt-BR/money';
import { CategoryIcon } from '../../category-icon';
import { loadEntry } from '../load';
import { typeName, whoAndWhen, entrySummary } from '../entry-format';
import { DeleteEntry } from './delete-entry';

// Entry detail (issue #12). The receipt comes after feature 3.

export default async function EntryDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; lancamentoId: string }>;
  searchParams: Promise<{ salvo?: string }>;
}) {
  const { id, lancamentoId: entryId } = await params;
  const { project, entry: l } = await loadEntry(id, entryId);
  const { salvo: saved } = await searchParams;
  const readOnly = await obraEstaSoConsulta(project.id);
  const category = categoryLabel(l.type, l.category);
  const type = typeName(l);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={`/obras/${project.id}/financeiro?mes=${monthOf(l.date)}`}
          aria-label={T.detail.backAria}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{type}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{project.name}</p>
        </div>
      </header>
      {readOnly && <FaixaSoConsulta />}

      <div className="pilha">
        {saved === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.detail.changeSaved}</p>
          </div>
        )}

        <div className="pilha pilha--estreita">
          <p className={`valor-saida${l.type === 'receita' ? ' valor-saida--entrada' : ''}`}>
            <span aria-hidden="true">{l.type === 'receita' ? '+' : '−'}</span>
            <span className="so-leitor">{T.detail.amountOf(type)} </span>
            <span className="card__cifrao">{T.currency}</span>
            {formatReais(l.amountCents)}
          </p>
          <p className="chip-escolhido">
            <CategoryIcon category={l.category} />
            <span>{category}</span>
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
            <dd>{whoAndWhen(l.createdByName, l.createdAt)}</dd>
          </div>
          <div>
            <dt>{T.detail.lastChange}</dt>
            <dd>{l.updatedAt ? whoAndWhen(l.updatedByName, l.updatedAt) : T.detail.none}</dd>
          </div>
        </dl>

        <LinkDeEditar
          soConsulta={readOnly}
          className="botao botao--secundario"
          href={`/obras/${project.id}/financeiro/${l.id}/editar`}
        >
          {T.detail.edit}
        </LinkDeEditar>

        {!readOnly && (
          <section className="zona-perigo" aria-labelledby="excluir-titulo">
            <h2 id="excluir-titulo">{T.detail.deleteTitle(type.toLowerCase())}</h2>
            <p>{T.detail.deleteHint}</p>
            <DeleteEntry id={l.id} type={l.type} summary={entrySummary(l)} />
          </section>
        )}
      </div>
    </main>
  );
}
