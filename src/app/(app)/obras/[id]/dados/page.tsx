import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { ROTA_DO_PLANO } from '@/app/plans/helpers';
import { IconeCompartilhar, IconeOk, IconeVoltar } from '@/app/icons';
import { formatarData, hojeEmSaoPaulo } from '@/lib/dates';
import { formatarReais } from '@/lib/money';
import { buscarObraAtiva } from '../find-project';
import { SairDaConta } from '../../../sign-out-button';
import { ArquivarObra } from './archive-project';
import { reabrirPrimeirosPassos } from '../../../primeiros-passos/actions';

export default async function DadosDaObra({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ salvos?: string }>;
}) {
  const { id } = await params;
  const obra = await buscarObraAtiva(id);
  const { salvos } = await searchParams;
  // criadoEm é um instante em UTC; a data mostrada é a de São Paulo.
  const soConsulta = await obraEstaSoConsulta(obra.id);
  const criadaEm = formatarData(hojeEmSaoPaulo(obra.criadoEm));

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}`} aria-label="Voltar para o início">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>Dados da obra</h1>
        </div>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {salvos === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>Dados da obra salvos.</p>
          </div>
        )}

        <dl className="dados">
          <div>
            <dt>Nome</dt>
            <dd>{obra.nome}</dd>
          </div>
          <div>
            <dt>Endereço</dt>
            <dd>{obra.endereco ?? 'Não informado'}</dd>
          </div>
          <div>
            <dt>Início</dt>
            <dd>{obra.inicio ? formatarData(obra.inicio) : 'Não informado'}</dd>
          </div>
          <div>
            <dt>Valor previsto</dt>
            <dd>
              {obra.valorPrevistoCentavos
                ? `R$ ${formatarReais(obra.valorPrevistoCentavos)}`
                : 'Não informado'}
            </dd>
          </div>
          <div>
            <dt>Criada por</dt>
            <dd>{obra.criadaPorNome ? `${obra.criadaPorNome}, em ${criadaEm}` : `Em ${criadaEm}`}</dd>
          </div>
        </dl>

        <Link className="card__link" href={`/obras/${obra.id}/link-do-dono`}>
          <IconeCompartilhar />
          Link do dono
        </Link>

        <form action={reabrirPrimeirosPassos}>
          <input type="hidden" name="obraId" value={obra.id} />
          <button type="submit" className="card__link botao-texto">
            Primeiros passos
          </button>
        </form>

        <LinkDeEditar
          soConsulta={soConsulta}
          className="botao botao--secundario"
          href={`/obras/${obra.id}/dados/editar`}
        >
          Editar dados
        </LinkDeEditar>

        <section className="secao" aria-labelledby="conta-titulo">
          <h2 id="conta-titulo">Sua conta</h2>
          <Link className="botao botao--secundario" href={ROTA_DO_PLANO}>
            Meu plano
          </Link>
          <p>Para entrar com outro login ou deixar o aparelho com outra pessoa.</p>
          <SairDaConta />
        </section>

        <section className="zona-perigo" aria-labelledby="arquivar-titulo">
          <h2 id="arquivar-titulo">Arquivar obra</h2>
          <p>
            Use quando a obra terminar. Ela sai da tela inicial e o link do dono deixa de abrir. Nada é
            apagado.
          </p>
          <ArquivarObra obraId={obra.id} nome={obra.nome} />
        </section>
      </div>
    </main>
  );
}
