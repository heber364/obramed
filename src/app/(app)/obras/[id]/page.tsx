import Link from 'next/link';
import { IconeAjustes, IconeCamera, IconeCompartilhar, IconeOk } from '@/app/icons';
import { AvisoDaVoltaDoAsaas, FaixaDaCobranca, lerVolta } from '@/app/plans/billing-banner';
import { FaixaSoConsulta, obraEstaSoConsulta } from '@/app/plans/read-only';
import { percentualDaObra, textoDasProntas } from '@/domain/rules/stages';
import { hojeEmSaoPaulo } from '@/lib/dates';
import { numeroLongo, saldo, subtituloDaObra, totalGasto } from '../summary';
import { buscarObraAtivaComResumo } from './find-project';
import { carregarPrimeirosPassos } from '../../primeiros-passos/load';
import { ListaDePrimeirosPassos } from '../../primeiros-passos/list';
import { firstSteps } from '@/i18n/pt-BR/first-steps';
import { rotasDosPassos } from '../../primeiros-passos/routes';

export default async function InicioDaObra({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ criada?: string; passos?: string; plano?: string }>;
}) {
  const { id } = await params;
  const { obra, resumo, etapas, fotos } = await buscarObraAtivaComResumo(id);
  const { criada, passos: avisoDosPassos, plano } = await searchParams;
  const volta = lerVolta(plano);
  const soConsulta = await obraEstaSoConsulta(obra.id);
  const passos = await carregarPrimeirosPassos();

  const subtitulo = subtituloDaObra(obra.inicio, hojeEmSaoPaulo());
  const gasto = totalGasto(resumo.saiuCentavos, obra.valorPrevistoCentavos);
  const caixa = saldo(resumo.entrouCentavos, resumo.saiuCentavos);
  const avanco = percentualDaObra(etapas);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1 className="cabecalho-tela__titulo-curto">{obra.nome}</h1>
          {subtitulo && <p className="cabecalho-tela__sub">{subtitulo}</p>}
        </div>
        <Link
          className="botao-icone"
          href={`/obras/${obra.id}/link-do-dono`}
          aria-label="Compartilhar com o dono"
        >
          <IconeCompartilhar />
        </Link>
        <Link className="botao-icone" href={`/obras/${obra.id}/dados`} aria-label="Ficha da obra">
          <IconeAjustes />
        </Link>
      </header>
      {soConsulta ? <FaixaSoConsulta /> : <FaixaDaCobranca />}

      <div className="pilha">
        {volta && <AvisoDaVoltaDoAsaas volta={volta} />}

        {passos && (
          <ListaDePrimeirosPassos passos={passos} rotas={rotasDosPassos(obra.id)} obraId={obra.id} />
        )}

        {!passos && avisoDosPassos === 'fechada' && (
          <div className="aviso" role="status">
            <IconeOk />
            <div>
              <p>
                <strong>{firstSteps.dismissed}</strong>
              </p>
              <p>{firstSteps.whereToReopen}</p>
            </div>
          </div>
        )}

        {criada === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>Obra criada. Agora é só lançar.</p>
          </div>
        )}

        {avanco === null ? (
          <section className="card" aria-label="Avanço da obra">
            <p className="card__rotulo">Avanço da obra</p>
            <p className="card__numero" aria-label="sem medição">
              —
            </p>
            <p className="card__legenda">O avanço aparece quando as etapas forem cadastradas.</p>
            <Link className="card__link" href={`/obras/${obra.id}/avanco`}>
              Cadastrar etapas
            </Link>
          </section>
        ) : (
          <Link className="card" href={`/obras/${obra.id}/avanco`} aria-label={`Avanço da obra, ${avanco}%`}>
            <p className="card__rotulo">Avanço da obra</p>
            <p className="card__numero">{avanco}%</p>
            <span className="progresso" aria-hidden="true">
              <span className="progresso__barra" style={{ width: `${avanco}%` }} />
            </span>
            <p className="card__legenda">{textoDasProntas(etapas)}</p>
          </Link>
        )}

        <section className="card" aria-label="Total gasto">
          <div className="card__topo">
            <p className="card__rotulo">Total gasto</p>
            {gasto.acimaDoPrevisto && <span className="etiqueta etiqueta--alerta">Acima do previsto</span>}
          </div>
          <p className={`card__numero${numeroLongo(gasto.numero) ? ' card__numero--longo' : ''}`}>
            <span className="card__cifrao">R$</span>
            {gasto.numero}
          </p>
          <p className="card__legenda">{gasto.legenda}</p>
        </section>

        <section className="card card--destaque" aria-label="Saldo">
          <div className="card__topo">
            <p className="card__rotulo">Saldo</p>
            {caixa.negativo && <span className="etiqueta">Negativo</span>}
          </div>
          <p
            className={`card__numero${numeroLongo(caixa.numero) ? ' card__numero--longo' : ''}`}
            aria-label={caixa.rotuloAcessivel}
          >
            {caixa.negativo && '−'}
            <span className="card__cifrao">R$</span>
            {caixa.numero}
          </p>
          <p className="card__legenda">{caixa.legenda}</p>
        </section>

        <Link className="card__link" href={`/obras/${obra.id}/fotos`}>
          <IconeCamera />
          {fotos === 0 ? 'Fotos da obra' : `Todas as fotos · ${fotos}`}
        </Link>
      </div>
    </main>
  );
}
