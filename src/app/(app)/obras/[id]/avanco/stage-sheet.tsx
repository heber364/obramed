'use client';

import Link from 'next/link';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeAlerta, IconeErro, IconeFechar, IconeHistorico } from '@/app/icons';
import { progress as T } from '@/i18n/pt-BR/progress';
import {
  andarUmPasso,
  lerPercentualDigitado,
  PASSO_DO_ANDAMENTO,
  percentualDaObra,
  percentualDaObraCom,
  type PesoEAndamento,
} from '@/domain/rules/stages';
import { atualizarAndamento, type EstadoDoAndamento } from './actions';
import { avisoDeMudouAntes, efeitoNaObra } from './notices';

interface EtapaDaFolha extends PesoEAndamento {
  id: string;
  nome: string;
}

const MARCAS = [0, 25, 50, 75, 100];

/**
 * Folha que sobe do rodapé para dizer quanto da etapa está feito. É um
 * <dialog> modal: o foco fica preso dentro, Esc fecha sem salvar e, ao
 * fechar, o foco volta para a linha que abriu a folha.
 */
export function FolhaDaEtapa({
  obraId,
  etapa,
  etapas,
}: {
  obraId: string;
  etapa: EtapaDaFolha;
  etapas: readonly (PesoEAndamento & { id: string })[];
}) {
  const router = useRouter();
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const [esperado, setEsperado] = useState(etapa.percentualConcluido);
  const [valor, setValor] = useState(etapa.percentualConcluido);
  // O que está no campo de digitar. Pode estar no meio da digitação ("" ou
  // "120"); o valor só muda quando o texto é um inteiro de 0 a 100.
  const [digitado, setDigitado] = useState(String(etapa.percentualConcluido));
  const digitadoValido = lerPercentualDigitado(digitado) !== null;

  const [estado, enviar, salvando] = useActionState(
    async (_anterior: EstadoDoAndamento, form: FormData): Promise<EstadoDoAndamento> => {
      try {
        const resposta = await atualizarAndamento({}, form);
        // Outra pessoa mudou antes: a folha passa a mostrar o valor novo.
        if (resposta.mudouAntes) {
          setEsperado(resposta.mudouAntes.percentual);
          setValor(resposta.mudouAntes.percentual);
          setDigitado(String(resposta.mudouAntes.percentual));
        }
        return resposta;
      } catch (erro) {
        // O redirect depois de salvar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        return { falhou: true };
      }
    },
    {},
  );

  useEffect(() => {
    const dialogo = dialogoRef.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  function fechar() {
    router.replace(`/obras/${obraId}/avanco`, { scroll: false });
    document.getElementById(`etapa-${etapa.id}`)?.focus();
  }

  const mudar = (novo: number) => {
    const limitado = Math.max(0, Math.min(100, novo));
    setValor(limitado);
    setDigitado(String(limitado));
  };
  const digitar = (texto: string) => {
    const so = texto.replace(/\D/g, '').slice(0, 3);
    setDigitado(so);
    const lido = lerPercentualDigitado(so);
    if (lido !== null) setValor(lido);
  };
  const comEsperado = etapas.map((e) => (e.id === etapa.id ? { ...e, percentualConcluido: esperado } : e));
  const efeito = efeitoNaObra(
    percentualDaObra(comEsperado),
    percentualDaObraCom(comEsperado, etapa.id, valor),
  );
  const semMudanca = valor === esperado;
  const erroDoDigitado = digitadoValido ? undefined : T.sheet.typeError;

  let erro: string | undefined;
  if (estado.falhou) erro = T.sheet.saveFailed(esperado);
  else if (estado.erro) erro = estado.erro;

  return (
    <dialog
      ref={dialogoRef}
      className="folha"
      aria-labelledby="folha-titulo"
      aria-describedby="folha-sub"
      onClose={fechar}
    >
      <form action={enviar} className="pilha">
        <input type="hidden" name="etapaId" value={etapa.id} />
        <input type="hidden" name="esperado" value={esperado} />
        {/* O valor vai por aqui, não pelo deslizante: com passo 5, o navegador
            arredondaria um 37 digitado para 35 ao enviar. */}
        <input type="hidden" name="percentual" value={valor} />

        <div className="folha__topo">
          <div>
            <h2 id="folha-titulo" className="folha__titulo">
              {etapa.nome}
            </h2>
            <p id="folha-sub" className="folha__sub">
              {T.sheet.subtitle(etapa.peso, esperado)}
            </p>
          </div>
          <button
            type="button"
            className="botao-icone"
            aria-label={T.sheet.closeWithoutSaving}
            onClick={() => dialogoRef.current?.close()}
          >
            <IconeFechar />
          </button>
        </div>

        {estado.mudouAntes && (
          <div className="aviso aviso--alerta" role="status">
            <IconeAlerta />
            <p>{avisoDeMudouAntes(etapa.nome, estado.mudouAntes.percentual, estado.mudouAntes.porNome)}</p>
          </div>
        )}

        <div className="passos">
          <button
            type="button"
            className="passo"
            aria-label={T.sheet.less(PASSO_DO_ANDAMENTO)}
            disabled={salvando || valor <= 0}
            onClick={() => mudar(andarUmPasso(valor, -1))}
          >
            −{PASSO_DO_ANDAMENTO}
          </button>
          <output className="passos__valor" htmlFor="folha-deslizante" aria-live="polite">
            {valor}%
          </output>
          <button
            type="button"
            className="passo"
            aria-label={T.sheet.more(PASSO_DO_ANDAMENTO)}
            disabled={salvando || valor >= 100}
            onClick={() => mudar(andarUmPasso(valor, 1))}
          >
            +{PASSO_DO_ANDAMENTO}
          </button>
        </div>

        <div className="deslizante">
          <input
            id="folha-deslizante"
            type="range"
            min={0}
            max={100}
            step={PASSO_DO_ANDAMENTO}
            value={valor}
            disabled={salvando}
            onChange={(ev) => mudar(Number(ev.target.value))}
            aria-label={T.sheet.sliderLabel(etapa.nome)}
            aria-valuetext={T.sheet.sliderValue(valor)}
            style={{ '--valor': `${valor}%` } as React.CSSProperties}
          />
          <div className="deslizante__marcas" aria-hidden="true">
            {MARCAS.map((m) => (
              <span key={m}>{m}</span>
            ))}
          </div>
        </div>

        <div className="campo folha__digitar">
          <label className="campo__rotulo" htmlFor="folha-digitado">
            {T.sheet.typeValue}
          </label>
          <div className="folha__digitar-linha">
            <input
              id="folha-digitado"
              className="campo__entrada campo__entrada--valor"
              value={digitado}
              inputMode="numeric"
              pattern="[0-9]{1,3}"
              maxLength={3}
              autoComplete="off"
              enterKeyHint="done"
              disabled={salvando}
              aria-invalid={!digitadoValido || undefined}
              aria-describedby={erroDoDigitado ? 'folha-digitado-erro' : undefined}
              onChange={(ev) => digitar(ev.target.value)}
            />
            <span aria-hidden="true">%</span>
          </div>
          {erroDoDigitado && (
            <p id="folha-digitado-erro" className="campo__erro">
              {erroDoDigitado}
            </p>
          )}
        </div>

        {efeito && (
          <p className="folha__efeito" aria-live="polite">
            {efeito}
          </p>
        )}

        {erro && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{erro}</p>
          </div>
        )}

        <button
          type="submit"
          className="botao"
          disabled={salvando || semMudanca || !digitadoValido}
          aria-busy={salvando || undefined}
        >
          {salvando ? T.saving : T.sheet.save(valor)}
        </button>

        <Link className="folha__link" href={`/obras/${obraId}/avanco/${etapa.id}/historico`}>
          <IconeHistorico />
          {T.sheet.history}
        </Link>
      </form>
    </dialog>
  );
}
