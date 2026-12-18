import Link from 'next/link';
import { IconeAvancar, IconeEquipe, IconeMais, IconeOk, IconeVoltar } from '@/app/icones';
import { carregarEquipe } from './carregar';
import {
  avisoDaEquipe,
  iniciais,
  lerOrigem,
  naEquipe,
  quantasPessoas,
  TEXTOS_DA_EQUIPE,
  voltarDaEquipe,
} from './textos';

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
        <Link className="botao-icone" href={voltarDaEquipe(obra.id, de)} aria-label="Voltar para o diário">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Equipe</h1>
          <p className="cabecalho-tela__sub">{obra.nome}</p>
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
            <h2 className="equipe-vazia__titulo">{TEXTOS_DA_EQUIPE.semEquipeTitulo}</h2>
            <p>{TEXTOS_DA_EQUIPE.semEquipe}</p>
            <p className="campo__ajuda">{TEXTOS_DA_EQUIPE.valeParaTodas}</p>
          </div>
        ) : (
          <>
            <div className="equipe__topo">
              <p className="equipe__contagem">{quantasPessoas(pessoas.length)}</p>
              <p className="campo__ajuda">Toque para editar</p>
            </div>
            <ul className="equipe">
              {pessoas.map((p) => (
                <li key={p.id}>
                  <Link
                    className="equipe__pessoa"
                    href={naEquipe(obra.id, `/${p.id}`, de)}
                    aria-label={`Editar ${p.nome}, ${p.funcao}`}
                  >
                    <span className="equipe__iniciais" aria-hidden="true">
                      {iniciais(p.nome)}
                    </span>
                    <span className="equipe__texto">
                      <strong>{p.nome}</strong>
                      <span>{p.funcao}</span>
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
            {fora.length} fora da equipe · ver
          </Link>
        )}
      </div>

      <div className="barra-acoes">
        <Link className="botao" href={naEquipe(obra.id, '/nova', de)}>
          <IconeMais />
          Adicionar pessoa
        </Link>
      </div>
    </main>
  );
}
