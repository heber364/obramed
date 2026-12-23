import Link from 'next/link';
import { IconeAvanco, IconeEditar, IconeOk } from '@/app/icons';
import { BotaoDoPro } from '@/app/plans/pro-button';
import { FaixaSoConsulta } from '@/app/plans/read-only';
import { textoDasProntas } from '@/domain/rules/stages';
import { progress as T } from '@/i18n/pt-BR/progress';
import { carregarAvanco, idDaUrl } from './load';
import { FolhaDaEtapa } from './stage-sheet';
import { avisoDeAtualizada, rotuloDaEtapa } from './notices';

// Avanço físico da obra (issue #16). A folha de atualizar abre com
// ?etapa=[id], para o Voltar do celular fechar a folha.

export default async function Avanco({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ etapa?: string; atualizada?: string; criadas?: string; salvas?: string }>;
}) {
  const { id } = await params;
  const busca = await searchParams;
  const { obra, etapas, percentual, aberta, atualizada, variacao, plano } = await carregarAvanco(
    id,
    idDaUrl(busca.etapa),
    idDaUrl(busca.atualizada),
  );
  const base = `/obras/${obra.id}/avanco`;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{T.title}</h1>
          <p className="cabecalho-tela__sub cabecalho-tela__titulo-curto">{obra.nome}</p>
        </div>
        {etapas.length > 0 && !plano.soConsulta && (
          <Link
            className="botao-icone"
            href={`${base}/etapas`}
            aria-label={plano.plano === 'pro' ? T.editStages : T.viewStages}
          >
            <IconeEditar />
          </Link>
        )}
      </header>
      {plano.soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {busca.criadas && etapas.length > 0 && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.stagesCreated(etapas.length)}</p>
          </div>
        )}
        {busca.salvas === '1' && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{T.stagesSaved}</p>
          </div>
        )}
        {atualizada && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{avisoDeAtualizada(atualizada.nome, atualizada.percentualConcluido, percentual)}</p>
          </div>
        )}

        {etapas.length === 0 ? (
          <div className="vazio vazio--avanco">
            <span className="vazio__icone">
              <IconeAvanco />
            </span>
            <p className="vazio__titulo">{T.empty.title}</p>
            <p>{T.empty.intro}</p>
            <p>{plano.plano === 'pro' ? T.empty.startPro : T.empty.startFree}</p>
            {!plano.soConsulta && (
              <Link className="botao" href={`${base}/modelo`}>
                {T.empty.useTemplate}
              </Link>
            )}
            {plano.soConsulta ? null : plano.plano === 'pro' ? (
              <Link className="botao botao--secundario" href={`${base}/etapas`}>
                {T.empty.fromScratch}
              </Link>
            ) : (
              <BotaoDoPro
                motivo="etapas"
                rotulo={T.empty.fromScratch}
                testeUsado={plano.testeUsado}
                podeAssinar={plano.podeAssinar}
              />
            )}
          </div>
        ) : (
          <>
            <section className="card" aria-label={T.card.label}>
              <div className="card__topo">
                <p className="card__rotulo">{T.card.ready}</p>
                <p className="card__legenda">{textoDasProntas(etapas)}</p>
              </div>
              <p className="card__numero card__numero--avanco">{percentual ?? 0}%</p>
              <div
                className="progresso progresso--grossa"
                role="progressbar"
                aria-label={T.card.ready}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percentual ?? 0}
              >
                <div className="progresso__barra" style={{ width: `${percentual ?? 0}%` }} />
              </div>
              {variacao && <p className="card__legenda">{variacao}</p>}
            </section>

            <ul className="etapas">
              {etapas.map((e) => {
                const pronta = e.percentualConcluido === 100;
                const classes = ['etapas__item', e.id === atualizada?.id ? 'etapas__item--destaque' : '']
                  .filter(Boolean)
                  .join(' ');
                const conteudo = (
                  <>
                    <span className="etapas__linha">
                      <span className="etapas__texto">
                        <span className="etapas__nome">{e.nome}</span>
                        <span className="etapas__peso">{T.weight(e.peso)}</span>
                      </span>
                      {pronta ? (
                        <span className="etiqueta etiqueta--sucesso">
                          <IconeOk />
                          {T.card.stageReady}
                        </span>
                      ) : (
                        <span className="etapas__valor">{e.percentualConcluido}%</span>
                      )}
                    </span>
                    {!pronta && (
                      <span className="progresso progresso--fina" aria-hidden="true">
                        <span className="progresso__barra" style={{ width: `${e.percentualConcluido}%` }} />
                      </span>
                    )}
                  </>
                );
                return (
                  <li key={e.id}>
                    {plano.soConsulta ? (
                      <div id={`etapa-${e.id}`} className={classes}>
                        {conteudo}
                      </div>
                    ) : (
                      <Link
                        id={`etapa-${e.id}`}
                        className={classes}
                        href={`${base}?etapa=${e.id}`}
                        scroll={false}
                        aria-label={rotuloDaEtapa(e.nome, e.percentualConcluido, e.peso)}
                      >
                        {conteudo}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>

      {aberta && !plano.soConsulta && (
        <FolhaDaEtapa
          key={`${aberta.id}-${aberta.percentualConcluido}`}
          obraId={obra.id}
          etapa={{
            id: aberta.id,
            nome: aberta.nome,
            peso: aberta.peso,
            percentualConcluido: aberta.percentualConcluido,
          }}
          etapas={etapas.map((e) => ({ id: e.id, peso: e.peso, percentualConcluido: e.percentualConcluido }))}
        />
      )}
    </main>
  );
}
