'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconeAlerta, IconeErro, IconeFechar, IconeVoltar } from '@/app/icons';
import type { Weather } from '@/domain/entities';
import { WEATHERS, MAX_SERVICES_LENGTH } from '@/domain/rules/diary';
import { dailyLog as T } from '@/i18n/pt-BR/daily-log';
import { dayAndMonth } from '@/lib/dates';
import { diaTemRegistro, photosOfDate, salvarDia, type EstadoDoDia } from './actions';
import { CampoDaData } from './date-field';
import type { FotoDaTela } from '../fotos/photo-helpers';
import type { EquipeDoFormulario } from './load';
import { FotosDoDia, serverPhotosForDate } from './day-photos';
import { IconeDoClima } from './weather-icon';
import { QuemVeioHoje } from './who-came-today';
import { avisoDeLetras, climaPelaTecla, contagemDeLetras, type DiaDaLinha } from './diary-helpers';

interface Estado extends EstadoDoDia {
  /** Não chegou ao servidor ou o servidor falhou. O que foi digitado continua. */
  falha?: boolean;
  tentativa: number;
}

/**
 * Formulário do dia (#14). Sem `edicao`, registra um dia novo; com ela, edita
 * o registro daquele dia. A equipe do dia é o "Quem veio hoje" (#73) e as
 * fotos sobem na hora pelo "Fotos do dia" (#72). Todos os campos guardam o
 * valor no estado, para nada se perder se o envio falhar.
 */
export function FormularioDoDia({
  obraId,
  obraNome,
  hoje,
  edicao,
  equipe,
  fotos,
}: {
  obraId: string;
  obraNome: string;
  hoje: string;
  edicao?: DiaDaLinha;
  /** Quem está na equipe e quem veio, para o "Quem veio hoje" (#73). */
  equipe: EquipeDoFormulario;
  /** Fotos que o dia já tem (#72). */
  fotos: FotoDaTela[];
}) {
  const [data, setData] = useState(edicao?.date ?? hoje);
  const [clima, setClima] = useState<Weather | undefined>(edicao?.weather);
  const [servicos, setServicos] = useState(edicao?.services ?? '');
  const [ocupado, setOcupado] = useState<string>();
  const [fotoSubindo, setFotoSubindo] = useState(false);
  // Photos of the date picked after opening (new day only, issue 145).
  const [fotosDaData, setFotosDaData] = useState<{ date: string; photos: FotoDaTela[] }>({
    date: hoje,
    photos: fotos,
  });

  const dataRef = useRef<HTMLInputElement>(null);
  const climaRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const equipeRef = useRef<HTMLInputElement>(null);
  const servicosRef = useRef<HTMLTextAreaElement>(null);
  const ultimaConsulta = useRef<string>(undefined);

  const [estado, enviar, enviando] = useActionState(
    async (anterior: Estado, form: FormData): Promise<Estado> => {
      const tentativa = anterior.tentativa + 1;
      try {
        return { ...(await salvarDia({}, form)), tentativa };
      } catch (erro) {
        // O redirect depois de salvar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        return { falha: true, tentativa };
      }
    },
    { tentativa: 0 },
  );

  // Depois de um envio com erro de campo, o foco vai para o primeiro campo errado.
  useEffect(() => {
    const erros = estado.erros;
    if (!erros) return;
    if (erros.data) dataRef.current?.focus();
    else if (erros.clima) climaRefs.current[0]?.focus();
    else if (erros.equipe) equipeRef.current?.focus();
    else if (erros.servicos) servicosRef.current?.focus();
  }, [estado]);

  async function trocarData(nova: string) {
    setData(nova);
    setOcupado(undefined);
    ultimaConsulta.current = nova;
    // New day: the photos shown belong to the picked date, so load that date's own.
    if (!edicao && nova !== fotosDaData.date) {
      void photosOfDate(obraId, nova).then(
        (photos) => {
          if (ultimaConsulta.current === nova) setFotosDaData({ date: nova, photos });
        },
        () => {
          // No answer: the date shows no photos and the server still links only what is sent.
        },
      );
    }
    if (nova === edicao?.date) return;
    try {
      const tem = await diaTemRegistro(obraId, nova);
      // Só vale a resposta da última data escolhida.
      if (ultimaConsulta.current === nova && tem) setOcupado(nova);
    } catch {
      // Sem resposta, o servidor confere de novo ao salvar.
    }
  }

  function teclaNoClima(evento: KeyboardEvent<HTMLDivElement>) {
    const proximo = climaPelaTecla(clima, evento.key);
    if (!proximo) return;
    evento.preventDefault();
    setClima(proximo);
    climaRefs.current[WEATHERS.findIndex((c) => c.value === proximo)]?.focus();
  }

  const diaOcupado = (ocupado ?? estado.diaJaRegistrado) === data && data !== edicao?.date ? data : undefined;
  const erros = estado.erros ?? {};
  const erroGeral = estado.falha ? T.saveFailedTryAgain : diaOcupado ? undefined : estado.erro;
  const voltarPara = edicao ? `/obras/${obraId}/diario/${edicao.date}` : `/obras/${obraId}/diario`;
  const climaEscolhido = WEATHERS.findIndex((c) => c.value === clima);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={voltarPara} aria-label={T.form.backWithoutSaving}>
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{edicao ? T.form.editTitle : T.title}</h1>
          <p className="cabecalho-tela__sub">{obraNome}</p>
        </div>
        <Link className="botao-icone" href={voltarPara} aria-label={T.form.closeWithoutSaving}>
          <IconeFechar />
        </Link>
      </header>

      <form action={enviar} noValidate aria-busy={enviando || undefined} className="pilha">
        {erroGeral && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{erroGeral}</p>
          </div>
        )}

        <input type="hidden" name="obraId" value={obraId} />
        {edicao && <input type="hidden" name="dataOriginal" value={edicao.date} />}
        <input type="hidden" name="clima" value={clima ?? ''} />

        <fieldset className="pilha" disabled={enviando}>
          <legend className="so-leitor">{T.form.legend}</legend>

          <CampoDaData
            data={data}
            hoje={hoje}
            erro={erros.data}
            aoTrocar={(nova) => void trocarData(nova)}
            entradaRef={dataRef}
          />

          {diaOcupado && (
            <div className="aviso aviso--alerta" role="alert">
              <IconeAlerta />
              <div className="pilha pilha--estreita">
                <p>{T.dayTaken(dayAndMonth(diaOcupado))}</p>
                <Link className="botao botao--secundario" href={`/obras/${obraId}/diario/${diaOcupado}`}>
                  {T.form.openDay(dayAndMonth(diaOcupado))}
                </Link>
              </div>
            </div>
          )}

          <div className="campo">
            <p className="campo__rotulo" id="dia-clima-rotulo">
              {T.weather}
            </p>
            <div
              className={`clima${erros.clima ? ' clima--erro' : ''}`}
              role="radiogroup"
              aria-labelledby="dia-clima-rotulo"
              aria-required="true"
              aria-invalid={erros.clima ? true : undefined}
              aria-describedby={erros.clima ? 'dia-erro-clima' : undefined}
              onKeyDown={teclaNoClima}
            >
              {WEATHERS.map((opcao, i) => {
                const escolhido = opcao.value === clima;
                const focavel = escolhido || (climaEscolhido < 0 && i === 0);
                return (
                  <button
                    key={opcao.value}
                    ref={(el) => {
                      climaRefs.current[i] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={escolhido}
                    tabIndex={focavel ? 0 : -1}
                    className="clima__opcao"
                    onClick={() => setClima(opcao.value)}
                  >
                    <IconeDoClima clima={opcao.value} />
                    {opcao.label}
                  </button>
                );
              })}
            </div>
            {erros.clima && (
              <p id="dia-erro-clima" className="campo__erro">
                {erros.clima}
              </p>
            )}
          </div>

          <QuemVeioHoje
            obraId={obraId}
            origem={edicao?.date ?? 'hoje'}
            equipe={equipe}
            avulsosRef={equipeRef}
            {...(erros.equipe && { erro: erros.equipe })}
          />

          <div className="campo">
            <div className="campo__topo">
              <label className="campo__rotulo" htmlFor="dia-servicos">
                {T.whatWasDone}
              </label>
              <span className="campo__ajuda" aria-hidden="true">
                {contagemDeLetras(servicos)}
              </span>
            </div>
            <textarea
              ref={servicosRef}
              id="dia-servicos"
              name="servicos"
              className="campo__entrada"
              rows={3}
              maxLength={MAX_SERVICES_LENGTH}
              placeholder={T.form.servicesPlaceholder}
              value={servicos}
              aria-required="true"
              aria-invalid={erros.servicos ? true : undefined}
              aria-describedby={erros.servicos ? 'dia-erro-servicos' : undefined}
              onChange={(e) => setServicos(e.currentTarget.value)}
            />
            <p className="so-leitor" aria-live="polite">
              {avisoDeLetras(servicos)}
            </p>
            {erros.servicos && (
              <p id="dia-erro-servicos" className="campo__erro">
                {erros.servicos}
              </p>
            )}
          </div>
        </fieldset>

        {/* Fora do fieldset: a foto que está subindo continua enquanto o dia salva. */}
        <FotosDoDia
          obraId={obraId}
          data={data}
          fotos={serverPhotosForDate({
            followsTheDay: edicao !== undefined,
            loaded: fotos,
            fetched: fotosDaData,
            date: data,
          })}
          aoMudarEnvio={setFotoSubindo}
        />

        <div className="barra-acoes">
          <button
            type="submit"
            className="botao"
            disabled={enviando || fotoSubindo || diaOcupado !== undefined}
            aria-busy={enviando || undefined}
          >
            {enviando
              ? T.form.saving
              : fotoSubindo
                ? T.form.uploadingPhotos
                : estado.falha
                  ? T.retry
                  : T.form.save}
          </button>
        </div>
      </form>
    </main>
  );
}
