import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { team as T } from '@/i18n/pt-BR/team';
import { loadCrew } from '../load';
import { BringBack } from '../bring-back';
import { initials, readOrigin, inCrew } from '../crew-helpers';

/** Who was removed from the crew, with "Pôr de volta". */
export default async function OutsideCrew({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const from = readOrigin((await searchParams).de);
  const { project, outside } = await loadCrew(id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={inCrew(project.id, '', from)} aria-label={T.backToTeam}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.out.title}</h1>
          <p className="cabecalho-tela__sub">{project.name}</p>
        </div>
      </header>

      <div className="pilha">
        <p className="campo__ajuda">{T.out.hint}</p>
        {outside.length === 0 ? (
          <p>{T.out.empty}</p>
        ) : (
          <ul className="equipe">
            {outside.map((p) => (
              <li key={p.id} className="equipe__pessoa">
                <span className="equipe__iniciais" aria-hidden="true">
                  {initials(p.name)}
                </span>
                <span className="equipe__texto">
                  <strong>{p.name}</strong>
                  <span>{p.jobTitle}</span>
                </span>
                <BringBack projectId={project.id} memberId={p.id} name={p.name} from={from} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
