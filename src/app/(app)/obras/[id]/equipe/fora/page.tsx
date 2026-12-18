import Link from 'next/link';
import { IconeVoltar } from '@/app/icones';
import { carregarEquipe } from '../carregar';
import { PorDeVolta } from '../por-de-volta';
import { iniciais, lerOrigem, naEquipe } from '../textos';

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
        <Link className="botao-icone" href={naEquipe(obra.id, '', de)} aria-label="Voltar para a equipe">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Fora da equipe</h1>
          <p className="cabecalho-tela__sub">{obra.nome}</p>
        </div>
      </header>

      <div className="pilha">
        <p className="campo__ajuda">Os dias em que essas pessoas vieram continuam no diário.</p>
        {fora.length === 0 ? (
          <p>Ninguém fora da equipe.</p>
        ) : (
          <ul className="equipe">
            {fora.map((p) => (
              <li key={p.id} className="equipe__pessoa">
                <span className="equipe__iniciais" aria-hidden="true">
                  {iniciais(p.nome)}
                </span>
                <span className="equipe__texto">
                  <strong>{p.nome}</strong>
                  <span>{p.funcao}</span>
                </span>
                <PorDeVolta obraId={obra.id} pessoaId={p.id} nome={p.nome} de={de} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
