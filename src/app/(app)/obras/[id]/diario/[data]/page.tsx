import Link from 'next/link';
import { FaixaSoConsulta, LinkDeEditar, obraEstaSoConsulta } from '@/app/plans/read-only';
import { IconeEditar, IconeEquipe, IconeVoltar } from '@/app/icons';
import { rotuloDoClima, textoDaEquipe } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth, shortDayLabel } from '@/lib/dates';
import { carregarDiaAberto } from '../load';
import { CompartilharODiario } from '../share-diary';
import { FotosDoDiaAberto } from '../day-photos-open';
import { IconeDoClima } from '../weather-icon';
import { rodapeDoDia, semCadastro } from '../diary-helpers';

export default async function DiaDoDiario({ params }: { params: Promise<{ id: string; data: string }> }) {
  const { id, data } = await params;
  const { obra, registro, quem, fotos, compartilhar } = await carregarDiaAberto(id, data);
  const avulsos = Math.max(0, registro.equipe - quem.length);
  const soConsulta = await obraEstaSoConsulta(obra.id);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={`/obras/${obra.id}/diario`} aria-label={T.day.backToDiary}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{shortDayLabel(registro.data)}</h1>
          <p className="cabecalho-tela__sub">{obra.nome}</p>
        </div>
        <CompartilharODiario
          obraId={obra.id}
          data={registro.data}
          diaCurto={dayAndMonth(registro.data)}
          {...compartilhar}
        />
      </header>
      {soConsulta && <FaixaSoConsulta />}

      <div className="pilha">
        <div className="dia-resumo">
          <section className="card" aria-label={T.weather}>
            <p className="card__rotulo">{T.weather}</p>
            <p className="dia-resumo__valor">
              <IconeDoClima clima={registro.clima} />
              {rotuloDoClima(registro.clima)}
            </p>
          </section>
          <section className="card" aria-label={T.crew}>
            <p className="card__rotulo">{T.crew}</p>
            <p className="dia-resumo__valor">
              <IconeEquipe />
              {textoDaEquipe(registro.equipe)}
            </p>
          </section>
        </div>

        {quem.length > 0 && (
          <section className="pilha pilha--estreita" aria-labelledby="dia-quem">
            <h2 id="dia-quem" className="grupo-dia__titulo">
              {T.day.whoWasOnSite}
            </h2>
            <ul className="quem-esteve">
              {quem.map((p, i) => (
                <li key={i}>
                  <strong>{p.nome}</strong>
                  <span>{p.funcao}</span>
                </li>
              ))}
              {avulsos > 0 && (
                <li>
                  <strong>{semCadastro(avulsos)}</strong>
                  <span>{T.day.casualWorker(avulsos)}</span>
                </li>
              )}
            </ul>
          </section>
        )}

        {fotos.length > 0 && <FotosDoDiaAberto obraId={obra.id} fotos={fotos} podeApagar={!soConsulta} />}

        <section className="pilha pilha--estreita" aria-labelledby="dia-feito">
          <h2 id="dia-feito" className="grupo-dia__titulo">
            {T.whatWasDone}
          </h2>
          <p className="texto-do-dia">{registro.servicos}</p>
        </section>

        <p className="campo__ajuda">{rodapeDoDia(registro)}</p>

        <div className="barra-acoes">
          <LinkDeEditar
            soConsulta={soConsulta}
            className="botao botao--secundario"
            href={`/obras/${obra.id}/diario/${registro.data}/editar`}
          >
            <IconeEditar />
            {T.day.edit}
          </LinkDeEditar>
        </div>
      </div>
    </main>
  );
}
