import Link from 'next/link';
import { IconeAvancar, IconeEquipe, IconeMais, IconeOk, IconeVoltar } from '@/app/icons';
import { team as T } from '@/i18n/pt-BR/team';
import { avisoDaEquipe, iniciais, lerOrigem, naEquipe, voltarDaEquipe } from './crew-helpers';
import { carregarEquipe } from './load';

/** Equipe da conta (#73, telas D2-equipe e D2-equipe-vazia). */
export default async function Equipe({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const busca = await searchParams;
  const de = lerOrigem(busca.de);
  const { obra, naEquipe: pessoas, fora } = await carregarEquipe(id);
  const aviso = avisoDaEquipe(busca);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={voltarDaEquipe(obra.id, de)} aria-label={T.backToDiary}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{obra.name}</p>
        </div>
      </header>

      <div className="pilha">
        {aviso && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{aviso}</p>
          </div>
        )}

        {pessoas.length === 0 ? (
          <div className="equipe-vazia">
            <span className="vazio__icone">
              <IconeEquipe />
            </span>
            <h2 className="equipe-vazia__titulo">{T.empty.title}</h2>
            <p>{T.empty.text}</p>
            <p className="campo__ajuda">{T.empty.appliesToAll}</p>
          </div>
        ) : (
          <>
            <div className="equipe__topo">
              <p className="equipe__contagem">{T.peopleCount(pessoas.length)}</p>
              <p className="campo__ajuda">{T.tapToEdit}</p>
            </div>
            <ul className="equipe">
              {pessoas.map((p) => (
                <li key={p.id}>
                  <Link
                    className="equipe__pessoa"
                    href={naEquipe(obra.id, `/${p.id}`, de)}
                    aria-label={T.editPerson(p.name, p.jobTitle)}
                  >
                    <span className="equipe__iniciais" aria-hidden="true">
                      {iniciais(p.name)}
                    </span>
                    <span className="equipe__texto">
                      <strong>{p.name}</strong>
                      <span>{p.jobTitle}</span>
                    </span>
                    <IconeAvancar />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        {fora.length > 0 && (
          <Link className="equipe__fora" href={naEquipe(obra.id, '/fora', de)}>
            {T.outOfTeamLink(fora.length)}
          </Link>
        )}
      </div>

      <div className="barra-acoes">
        <Link className="botao" href={naEquipe(obra.id, '/nova', de)}>
          <IconeMais />
          {T.addPerson}
        </Link>
      </div>
    </main>
  );
}
