import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeDiario, IconeEditar, IconeMais, IconeOk } from '@/app/icons';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { todayInSaoPaulo } from '@/lib/dates';
import { carregarDiario } from './load';
import { LinhaDoTempo } from './timeline';
import { avisoDeSalvo, diaDaLinha } from './diary-helpers';

export default async function Diario({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ registrado?: string; atualizado?: string }>;
}) {
  const { id } = await params;
  const { obra, pagina } = await carregarDiario(id);
  const aviso = avisoDeSalvo(await searchParams);
  const hoje = todayInSaoPaulo();
  const vazio = pagina.registros.length === 0;
  const hojeRegistrado = pagina.registros[0]?.data === hoje;
  const hojeHref = `/obras/${obra.id}/diario/hoje`;
  const soConsulta = await obraEstaSoConsulta(obra.id);

  return (
    <main>
      <header className="cabecalho-tela">
        <h1>{T.title}</h1>
        <p className="cabecalho-tela__sub">{obra.nome}</p>
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        {aviso && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{aviso}</p>
          </div>
        )}

        {vazio ? (
          <div className="vazio">
            <span className="vazio__icone">
              <IconeDiario />
            </span>
            <p className="vazio__titulo">{T.empty.title}</p>
            <p>{T.empty.hint}</p>
            <LinkDeEditar soConsulta={soConsulta} className="botao" href={hojeHref}>
              <IconeMais />
              {T.registerToday}
            </LinkDeEditar>
          </div>
        ) : (
          <>
            {!hojeRegistrado && (
              <div className="aviso aviso--hoje">
                <IconeDiario />
                <p>{T.noEntryToday}</p>
              </div>
            )}
            <LinhaDoTempo
              obraId={obra.id}
              hoje={hoje}
              inicio={pagina.registros.map(diaDaLinha)}
              proximaInicial={pagina.proximaAntesDe}
            />
            <div className="barra-acoes barra-acoes--sobre-barra-inferior">
              {hojeRegistrado ? (
                <LinkDeEditar soConsulta={soConsulta} className="botao botao--secundario" href={hojeHref}>
                  <IconeEditar />
                  {T.editToday}
                </LinkDeEditar>
              ) : (
                <LinkDeEditar soConsulta={soConsulta} className="botao botao--secundario" href={hojeHref}>
                  <IconeMais />
                  {T.registerToday}
                </LinkDeEditar>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
