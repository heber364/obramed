'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  IconeAlerta,
  IconeCalendario,
  IconeErro,
  IconeFechar,
  IconeMais,
  IconeMenos,
  IconeVoltar,
} from '@/app/icones';
import type { Clima } from '@/dominio/entidades';
import { CLIMAS, SERVICOS_MAXIMO } from '@/dominio/regras/diario';
import { diaEMes, rotuloLongoDoDia } from '@/lib/datas';
import { diaTemRegistro, salvarDia, type EstadoDoDia } from './acoes';
import { IconeDoClima } from './icone-do-clima';
import {
  avisoDeLetras,
  climaPelaTecla,
  contagemDeLetras,
  equipeDigitada,
  equipeMaisUm,
  palavraDaEquipe,
  type DiaDaLinha,
} from './textos';

interface Estado extends EstadoDoDia {
  /** Não chegou ao servidor ou o servidor falhou. O que foi digitado continua. */
  falha?: boolean;
  tentativa: number;
}

const FALHA = 'Não deu para salvar. Nada se perdeu. Tente de novo.';

/**
 * Formulário do dia (#14). Sem `edicao`, registra um dia novo; com ela, edita
 * o registro daquele dia. Todos os campos guardam o valor no estado, para nada
 * se perder se o envio falhar.
 */
export function FormularioDoDia({
  obraId,
  obraNome,
  hoje,
  edicao,
}: {
  obraId: string;
  obraNome: string;
  hoje: string;
  edicao?: DiaDaLinha;
}) {
  const [data, setData] = useState(edicao?.data ?? hoje);
  const [clima, setClima] = useState<Clima | undefined>(edicao?.clima);
  const [equipe, setEquipe] = useState(String(edicao?.equipe ?? 0));
  const [anuncioDaEquipe, setAnuncioDaEquipe] = useState('');
  const [servicos, setServicos] = useState(edicao?.servicos ?? '');
  const [ocupado, setOcupado] = useState<string>();

  const dataRef = useRef<HTMLInputElement>(null);
  const botaoDaData = useRef<HTMLButtonElement>(null);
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
    if (erros.data) botaoDaData.current?.focus();
    else if (erros.clima) climaRefs.current[0]?.focus();
    else if (erros.equipe) equipeRef.current?.focus();
    else if (erros.servicos) servicosRef.current?.focus();
  }, [estado]);

  async function trocarData(nova: string) {
    setData(nova);
    setOcupado(undefined);
    if (nova === edicao?.data) return;
    ultimaConsulta.current = nova;
    try {
      const tem = await diaTemRegistro(obraId, nova);
      // Só vale a resposta da última data escolhida.
      if (ultimaConsulta.current === nova && tem) setOcupado(nova);
    } catch {
      // Sem resposta, o servidor confere de novo ao salvar.
    }
  }

  function abrirData() {
    const campo = dataRef.current;
    if (!campo) return;
    try {
      campo.showPicker();
    } catch {
      campo.focus();
    }
  }

  function teclaNoClima(evento: KeyboardEvent<HTMLDivElement>) {
    const proximo = climaPelaTecla(clima, evento.key);
    if (!proximo) return;
    evento.preventDefault();
    setClima(proximo);
    climaRefs.current[CLIMAS.findIndex((c) => c.valor === proximo)]?.focus();
  }

  function mudarEquipe(passo: 1 | -1) {
    const nova = equipeMaisUm(equipe, passo);
    setEquipe(nova);
    setAnuncioDaEquipe(`${nova} ${palavraDaEquipe(nova)}`);
  }

  const diaOcupado = (ocupado ?? estado.diaJaRegistrado) === data && data !== edicao?.data ? data : undefined;
  const erros = estado.erros ?? {};
  const erroGeral = estado.falha ? FALHA : diaOcupado ? undefined : estado.erro;
  const voltarPara = edicao ? `/obras/${obraId}/diario/${edicao.data}` : `/obras/${obraId}/diario`;
  const climaEscolhido = CLIMAS.findIndex((c) => c.valor === clima);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link className="botao-icone" href={voltarPara} aria-label="Voltar sem salvar">
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>{edicao ? 'Editar o dia' : 'Diário'}</h1>
          <p className="cabecalho-tela__sub">{obraNome}</p>
        </div>
        <Link className="botao-icone" href={voltarPara} aria-label="Fechar sem salvar">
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
        {edicao && <input type="hidden" name="dataOriginal" value={edicao.data} />}
        <input type="hidden" name="clima" value={clima ?? ''} />

        <fieldset className="pilha" disabled={enviando}>
          <legend className="so-leitor">Dia do diário</legend>

          <div className="campo">
            <button
              ref={botaoDaData}
              type="button"
              className="botao botao--secundario"
              onClick={abrirData}
              aria-describedby={erros.data ? 'dia-erro-data' : undefined}
            >
              <IconeCalendario />
              <span>
                <span className="so-leitor">Data: </span>
                {rotuloLongoDoDia(data, hoje)}
              </span>
              <span className="botao__trocar">trocar</span>
            </button>
            <input
              ref={dataRef}
              className="so-leitor"
              type="date"
              name="data"
              value={data}
              max={hoje}
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => void trocarData(e.currentTarget.value || hoje)}
            />
            {erros.data && (
              <p id="dia-erro-data" className="campo__erro">
                {erros.data}
              </p>
            )}
          </div>

          {diaOcupado && (
            <div className="aviso aviso--alerta" role="alert">
              <IconeAlerta />
              <div className="pilha pilha--estreita">
                <p>{diaEMes(diaOcupado)} já tem registro. Cada dia tem um só. Abra para editar.</p>
                <Link className="botao botao--secundario" href={`/obras/${obraId}/diario/${diaOcupado}`}>
                  Abrir {diaEMes(diaOcupado)}
                </Link>
              </div>
            </div>
          )}

          <div className="campo">
            <p className="campo__rotulo" id="dia-clima-rotulo">
              Clima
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
              {CLIMAS.map((opcao, i) => {
                const escolhido = opcao.valor === clima;
                const focavel = escolhido || (climaEscolhido < 0 && i === 0);
                return (
                  <button
                    key={opcao.valor}
                    ref={(el) => {
                      climaRefs.current[i] = el;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={escolhido}
                    tabIndex={focavel ? 0 : -1}
                    className="clima__opcao"
                    onClick={() => setClima(opcao.valor)}
                  >
                    <IconeDoClima clima={opcao.valor} />
                    {opcao.rotulo}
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

          <div className="campo">
            <label className="campo__rotulo" htmlFor="dia-equipe">
              Equipe na obra
            </label>
            <div className="contador">
              <button
                type="button"
                className="contador__botao"
                aria-label="Uma pessoa a menos"
                onClick={() => mudarEquipe(-1)}
                disabled={equipe === '0' || equipe === ''}
              >
                <IconeMenos />
              </button>
              <span className="contador__valor">
                <input
                  ref={equipeRef}
                  id="dia-equipe"
                  name="equipe"
                  className="contador__numero"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  enterKeyHint="next"
                  value={equipe}
                  aria-invalid={erros.equipe ? true : undefined}
                  aria-describedby={`dia-equipe-palavra${erros.equipe ? ' dia-erro-equipe' : ''}`}
                  onChange={(e) => setEquipe(equipeDigitada(e.currentTarget.value))}
                  onBlur={() => setEquipe((v) => (v === '' ? '0' : v))}
                />
                <span id="dia-equipe-palavra">{palavraDaEquipe(equipe)}</span>
              </span>
              <button
                type="button"
                className="contador__botao"
                aria-label="Uma pessoa a mais"
                onClick={() => mudarEquipe(1)}
                disabled={equipe === '999'}
              >
                <IconeMais />
              </button>
            </div>
            <output className="so-leitor" aria-live="polite">
              {anuncioDaEquipe}
            </output>
            {erros.equipe && (
              <p id="dia-erro-equipe" className="campo__erro">
                {erros.equipe}
              </p>
            )}
          </div>

          <div className="campo">
            <div className="campo__topo">
              <label className="campo__rotulo" htmlFor="dia-servicos">
                O que foi feito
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
              maxLength={SERVICOS_MAXIMO}
              placeholder="Ex.: concretagem da laje do 2º andar"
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

        <div className="barra-acoes">
          <button
            type="submit"
            className="botao"
            disabled={enviando || diaOcupado !== undefined}
            aria-busy={enviando || undefined}
          >
            {enviando ? 'Salvando…' : estado.falha ? 'Tentar de novo' : 'Salvar o dia'}
          </button>
        </div>
      </form>
    </main>
  );
}
