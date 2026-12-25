import Link from 'next/link';
import { IconeAvancar, IconeEquipe, IconeMais, IconeOk, IconeVoltar } from '@/app/icons';
import { team as T } from '@/i18n/pt-BR/team';
import { crewNotice, initials, readOrigin, inCrew, backFromCrew } from './crew-helpers';
import { loadCrew } from './load';

/** Account crew (#73, screens D2-equipe and D2-equipe-vazia). */
export default async function Crew({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const search = await searchParams;
  const from = readOrigin(search.de);
  const { project, inCrew: members, outside } = await loadCrew(id);
  const notice = crewNotice(search);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={backFromCrew(project.id, from)} aria-label={T.backToDiary}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub">{project.name}</p>
        </div>
      </header>

      <div className="pilha">
        {notice && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{notice}</p>
          </div>
        )}

        {members.length === 0 ? (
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
              <p className="equipe__contagem">{T.peopleCount(members.length)}</p>
              <p className="campo__ajuda">{T.tapToEdit}</p>
            </div>
            <ul className="equipe">
              {members.map((p) => (
                <li key={p.id}>
                  <Link
                    className="equipe__pessoa"
                    href={inCrew(project.id, `/${p.id}`, from)}
                    aria-label={T.editPerson(p.name, p.jobTitle)}
                  >
                    <span className="equipe__iniciais" aria-hidden="true">
                      {initials(p.name)}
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

        {outside.length > 0 && (
          <Link className="equipe__fora" href={inCrew(project.id, '/fora', from)}>
            {T.outOfTeamLink(outside.length)}
          </Link>
        )}
      </div>

      <div className="barra-acoes">
        <Link className="botao" href={inCrew(project.id, '/nova', from)}>
          <IconeMais />
          {T.addPerson}
        </Link>
      </div>
    </main>
  );
}
