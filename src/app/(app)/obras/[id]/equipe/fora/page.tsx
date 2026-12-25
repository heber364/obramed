import Link from 'next/link';
import { IconeVoltar } from '@/app/icons';
import { team as T } from '@/i18n/pt-BR/team';
import { carregarEquipe } from '../load';
import { PorDeVolta } from '../bring-back';
import { iniciais, lerOrigem, naEquipe } from '../crew-helpers';

/** Quem foi tirado da equipe, com "Pôr de volta". */
export default async function ForaDaEquipe({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const de = lerOrigem((await searchParams).de);
  const { obra, fora } = await carregarEquipe(id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={naEquipe(obra.id, '', de)} aria-label={T.backToTeam}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.out.title}</h1>
          <p className="cabecalho-tela__sub">{obra.name}</p>
        </div>
      </header>

      <div className="pilha">
        <p className="campo__ajuda">{T.out.hint}</p>
        {fora.length === 0 ? (
          <p>{T.out.empty}</p>
        ) : (
          <ul className="equipe">
            {fora.map((p) => (
              <li key={p.id} className="equipe__pessoa">
                <span className="equipe__iniciais" aria-hidden="true">
                  {iniciais(p.name)}
                </span>
                <span className="equipe__texto">
                  <strong>{p.name}</strong>
                  <span>{p.jobTitle}</span>
                </span>
                <PorDeVolta obraId={obra.id} pessoaId={p.id} nome={p.name} de={de} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
