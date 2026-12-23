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
import { firstSteps } from '@/i18n/pt-BR/first-steps';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.data;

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
        <Link className="botao-icone" href={`/obras/${obra.id}`} aria-label={T.backToHome}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
        </div>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {salvos === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.saved}</p>
          </div>
        )}

        <dl className="dados">
          <div>
            <dt>{T.name}</dt>
            <dd>{obra.nome}</dd>
          </div>
          <div>
            <dt>{T.address}</dt>
            <dd>{obra.endereco ?? T.notInformed}</dd>
          </div>
          <div>
            <dt>{T.start}</dt>
            <dd>{obra.inicio ? formatarData(obra.inicio) : T.notInformed}</dd>
          </div>
          <div>
            <dt>{T.expectedValue}</dt>
            <dd>
              {obra.valorPrevistoCentavos ? `R$ ${formatarReais(obra.valorPrevistoCentavos)}` : T.notInformed}
            </dd>
          </div>
          <div>
            <dt>{T.createdBy}</dt>
            <dd>
              {obra.criadaPorNome ? T.createdByOn(obra.criadaPorNome, criadaEm) : T.createdOn(criadaEm)}
            </dd>
          </div>
        </dl>

        <Link className="card__link" href={`/obras/${obra.id}/link-do-dono`}>
          <IconeCompartilhar />
          {T.ownerLink}
        </Link>

        <form action={reabrirPrimeirosPassos}>
          <input type="hidden" name="obraId" value={obra.id} />
          <button type="submit" className="card__link botao-texto">
            {firstSteps.title}
          </button>
        </form>

        <LinkDeEditar
          soConsulta={soConsulta}
          className="botao botao--secundario"
          href={`/obras/${obra.id}/dados/editar`}
        >
          {T.editData}
        </LinkDeEditar>

        <section className="secao" aria-labelledby="conta-titulo">
          <h2 id="conta-titulo">{T.account}</h2>
          <Link className="botao botao--secundario" href={ROTA_DO_PLANO}>
            {T.myPlan}
          </Link>
          <p>{T.accountHelp}</p>
          <SairDaConta />
        </section>

        <section className="zona-perigo" aria-labelledby="arquivar-titulo">
          <h2 id="arquivar-titulo">{T.archiveTitle}</h2>
          <p>{T.archiveHelp}</p>
          <ArquivarObra obraId={obra.id} nome={obra.nome} />
        </section>
      </div>
    </main>
  );
}
