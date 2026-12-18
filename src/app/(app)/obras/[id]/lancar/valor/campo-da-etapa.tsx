'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconeAvanco, IconeCadeado, IconeFechar } from '@/app/icones';
import { ConviteDoPro } from '@/app/planos/convite-do-pro';
import { SeloPro } from '@/app/planos/selo-pro';
import { SEM_ETAPA } from '@/dominio/regras/despesa-por-etapa';

// Campo Etapa da despesa (issue 105, página 14 do canvas). Fica abaixo da Data,
// acima da Descrição. Receita não tem o campo.
//
// No Pro, manda etapaId: vazio é "Sem etapa". No Grátis não manda nada, e o
// servidor mantém a etapa que a despesa já tinha (editar não apaga o vínculo).

export interface EtapaDoCampo {
  id: string;
  nome: string;
}

export type PropsDoCampoDaEtapa =
  | {
      modo: 'pro';
      /** Etapas ativas, na ordem do Avanço. */
      etapas: EtapaDoCampo[];
      /** A etapa que o campo mostra ao abrir; null é "Sem etapa". */
      inicial: string | null;
      /** O nome da etapa inicial, também quando ela foi arquivada (só na edição). */
      nomeInicial: string | null;
      /** A inicial veio da última despesa: mostra "a mesma da última despesa". */
      daUltimaDespesa: boolean;
    }
  | { modo: 'sem-etapas'; avanco: string }
  | {
      modo: 'gratis';
      /** A despesa já tem etapa (gravada no Pro): fica como está. */
      nomeGuardado: string | null;
      testeUsado: boolean;
      podeAssinar: boolean;
    };

export function CampoDaEtapa(props: PropsDoCampoDaEtapa) {
  if (props.modo === 'sem-etapas') {
    return (
      <div className="campo-da-etapa campo-da-etapa--aviso">
        <IconeAvanco />
        <span className="campo-da-etapa__texto">
          <span className="campo-da-etapa__nome">Esta obra ainda não tem etapas</span>
          <Link className="campo-da-etapa__link" href={props.avanco}>
            Montar as etapas no Avanço
          </Link>
        </span>
      </div>
    );
  }
  if (props.modo === 'gratis') return <EtapaNoGratis {...props} />;
  return <EtapaNoPro {...props} />;
}

function EtapaNoGratis({
  nomeGuardado,
  testeUsado,
  podeAssinar,
}: Extract<PropsDoCampoDaEtapa, { modo: 'gratis' }>) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        className="campo-da-etapa campo-da-etapa--do-pro"
        aria-haspopup="dialog"
        onClick={() => setAberto(true)}
      >
        <IconeCadeado />
        <span className="campo-da-etapa__texto">
          <span className="campo-da-etapa__nome">
            {nomeGuardado ? `Etapa: ${nomeGuardado}` : 'Ligar a uma etapa'}
          </span>
          {nomeGuardado && (
            <span className="campo-da-etapa__detalhe">Fica como está. Para trocar, só no Pro.</span>
          )}
        </span>
        <SeloPro />
      </button>
      {aberto && (
        <ConviteDoPro
          motivo="despesa-por-etapa"
          testeUsado={testeUsado}
          podeAssinar={podeAssinar}
          onFechar={() => setAberto(false)}
        />
      )}
    </>
  );
}

function EtapaNoPro({
  etapas,
  inicial,
  nomeInicial,
  daUltimaDespesa,
}: Extract<PropsDoCampoDaEtapa, { modo: 'pro' }>) {
  const [escolhida, setEscolhida] = useState<string | null>(inicial);
  const [aberta, setAberta] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const opcoes = useRef<(HTMLButtonElement | null)[]>([]);

  // A etapa inicial pode estar arquivada (edição): aparece no campo, mas não na lista.
  const arquivada = inicial !== null && !etapas.some((e) => e.id === inicial);
  const nomeDe = (id: string | null) =>
    id === null
      ? SEM_ETAPA
      : (etapas.find((e) => e.id === id)?.nome ??
        (id === inicial && nomeInicial ? `${nomeInicial} (arquivada)` : SEM_ETAPA));
  const lista: (EtapaDoCampo | { id: null; nome: string })[] = [{ id: null, nome: SEM_ETAPA }, ...etapas];
  const marcada = lista.findIndex((o) => o.id === escolhida);

  useEffect(() => {
    const d = dialogo.current;
    if (aberta && d && !d.open) {
      d.showModal();
      opcoes.current[Math.max(marcada, 0)]?.focus();
    }
  }, [aberta, marcada]);

  function escolher(id: string | null) {
    setEscolhida(id);
    dialogo.current?.close();
  }

  // Setas andam entre as opções, como num grupo de rádio.
  function teclar(e: KeyboardEvent<HTMLDivElement>) {
    const atual = opcoes.current.findIndex((b) => b === document.activeElement);
    if (atual < 0) return;
    const passo =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (passo === 0) return;
    e.preventDefault();
    opcoes.current[(atual + passo + lista.length) % lista.length]?.focus();
  }

  const mostraUltima = daUltimaDespesa && escolhida === inicial && escolhida !== null;

  return (
    <>
      <input type="hidden" name="etapaId" value={escolhida ?? ''} />
      <button
        type="button"
        className="campo-da-etapa"
        aria-haspopup="dialog"
        aria-label={`Etapa: ${nomeDe(escolhida)}. Toque para trocar.`}
        onClick={() => setAberta(true)}
      >
        <IconeAvanco />
        <span className="campo-da-etapa__texto">
          <span className="campo-da-etapa__nome">Etapa: {nomeDe(escolhida)}</span>
          {mostraUltima && <span className="campo-da-etapa__detalhe">a mesma da última despesa</span>}
        </span>
        <span className="campo-da-etapa__trocar" aria-hidden="true">
          trocar
        </span>
      </button>

      {aberta && (
        <dialog
          ref={dialogo}
          className="folha"
          aria-labelledby="etapa-da-despesa-titulo"
          onClose={() => setAberta(false)}
        >
          <div className="pilha">
            <div className="folha__topo">
              <h2 id="etapa-da-despesa-titulo" className="folha__titulo">
                Etapa da despesa
              </h2>
              <button
                type="button"
                className="botao-icone"
                aria-label="Fechar"
                onClick={() => dialogo.current?.close()}
              >
                <IconeFechar />
              </button>
            </div>
            <div
              className="opcoes-da-etapa"
              role="radiogroup"
              aria-labelledby="etapa-da-despesa-titulo"
              onKeyDown={teclar}
            >
              {lista.map((o, i) => (
                <button
                  key={o.id ?? 'sem-etapa'}
                  ref={(el) => {
                    opcoes.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  className={`opcao-da-etapa${o.id === null ? ' opcao-da-etapa--sem' : ''}`}
                  aria-checked={o.id === escolhida}
                  tabIndex={i === Math.max(marcada, 0) ? 0 : -1}
                  onClick={() => escolher(o.id)}
                >
                  <span className="opcao-da-etapa__marca" aria-hidden="true" />
                  <span>{o.nome}</span>
                </button>
              ))}
            </div>
            <p className="folha__sub">
              {arquivada
                ? 'Etapas arquivadas não aparecem aqui. Se trocar, não dá para voltar para a arquivada.'
                : 'Etapas arquivadas não aparecem aqui.'}
            </p>
          </div>
        </dialog>
      )}
    </>
  );
}
