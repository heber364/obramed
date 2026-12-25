'use client';

import Link from 'next/link';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeAlerta, IconeErro, IconeFechar, IconeHistorico } from '@/app/icons';
import { progress as T } from '@/i18n/pt-BR/progress';
import {
  stepProgress,
  readTypedPercent,
  PROGRESS_STEP,
  projectPercent,
  projectPercentWith,
  type WeightAndProgress,
} from '@/domain/rules/stages';
import { updateProgress, type ProgressState } from './actions';
import { changedBeforeNotice, projectEffect } from './notices';

interface SheetStage extends WeightAndProgress {
  id: string;
  name: string;
}

const MARKS = [0, 25, 50, 75, 100];

/**
 * Sheet that rises from the bottom to say how much of the stage is done. It is a
 * modal <dialog>: focus stays trapped inside, Esc closes without saving and, on
 * close, focus goes back to the row that opened the sheet.
 */
export function StageSheet({
  projectId,
  stage,
  stages,
}: {
  projectId: string;
  stage: SheetStage;
  stages: readonly (WeightAndProgress & { id: string })[];
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [expected, setExpected] = useState(stage.percentComplete);
  const [amount, setAmount] = useState(stage.percentComplete);
  // What is in the typing field. It can be mid-typing ("" or
  // "120"); the value only changes when the text is an integer from 0 to 100.
  const [typed, setTyped] = useState(String(stage.percentComplete));
  const typedValid = readTypedPercent(typed) !== null;

  const [state, send, saving] = useActionState(
    async (previous: ProgressState, form: FormData): Promise<ProgressState> => {
      try {
        const response = await updateProgress({}, form);
        // Someone else changed it before: the sheet now shows the new value.
        if (response.changedBefore) {
          setExpected(response.changedBefore.percent);
          setAmount(response.changedBefore.percent);
          setTyped(String(response.changedBefore.percent));
        }
        return response;
      } catch (error) {
        // The redirect after saving arrives as a Next exception: let it through.
        unstable_rethrow(error);
        return { failed: true };
      }
    },
    {},
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function close() {
    router.replace(`/obras/${projectId}/avanco`, { scroll: false });
    document.getElementById(`etapa-${stage.id}`)?.focus();
  }

  const change = (next: number) => {
    const limited = Math.max(0, Math.min(100, next));
    setAmount(limited);
    setTyped(String(limited));
  };
  const type = (text: string) => {
    const only = text.replace(/\D/g, '').slice(0, 3);
    setTyped(only);
    const read = readTypedPercent(only);
    if (read !== null) setAmount(read);
  };
  const withExpected = stages.map((e) => (e.id === stage.id ? { ...e, percentComplete: expected } : e));
  const effect = projectEffect(
    projectPercent(withExpected),
    projectPercentWith(withExpected, stage.id, amount),
  );
  const noChange = amount === expected;
  const typedError = typedValid ? undefined : T.sheet.typeError;

  let error: string | undefined;
  if (state.failed) error = T.sheet.saveFailed(expected);
  else if (state.error) error = state.error;

  return (
    <dialog
      ref={dialogRef}
      className="folha"
      aria-labelledby="folha-titulo"
      aria-describedby="folha-sub"
      onClose={close}
    >
      <form action={send} className="pilha">
        <input type="hidden" name="etapaId" value={stage.id} />
        <input type="hidden" name="esperado" value={expected} />
        {/* O valor vai por aqui, não pelo deslizante: com passo 5, o navegador
            arredondaria um 37 digitado para 35 ao enviar. */}
        <input type="hidden" name="percentual" value={amount} />

        <div className="folha__topo">
          <div>
            <h2 id="folha-titulo" className="folha__titulo">
              {stage.name}
            </h2>
            <p id="folha-sub" className="folha__sub">
              {T.sheet.subtitle(stage.weight, expected)}
            </p>
          </div>
          <button
            type="button"
            className="botao-icone"
            aria-label={T.sheet.closeWithoutSaving}
            onClick={() => dialogRef.current?.close()}
          >
            <IconeFechar />
          </button>
        </div>

        {state.changedBefore && (
          <div className="aviso aviso--alerta" role="status">
            <IconeAlerta />
            <p>{changedBeforeNotice(stage.name, state.changedBefore.percent, state.changedBefore.byName)}</p>
          </div>
        )}

        <div className="passos">
          <button
            type="button"
            className="passo"
            aria-label={T.sheet.less(PROGRESS_STEP)}
            disabled={saving || amount <= 0}
            onClick={() => change(stepProgress(amount, -1))}
          >
            −{PROGRESS_STEP}
          </button>
          <output className="passos__valor" htmlFor="folha-deslizante" aria-live="polite">
            {amount}%
          </output>
          <button
            type="button"
            className="passo"
            aria-label={T.sheet.more(PROGRESS_STEP)}
            disabled={saving || amount >= 100}
            onClick={() => change(stepProgress(amount, 1))}
          >
            +{PROGRESS_STEP}
          </button>
        </div>

        <div className="deslizante">
          <input
            id="folha-deslizante"
            type="range"
            min={0}
            max={100}
            step={PROGRESS_STEP}
            value={amount}
            disabled={saving}
            onChange={(ev) => change(Number(ev.target.value))}
            aria-label={T.sheet.sliderLabel(stage.name)}
            aria-valuetext={T.sheet.sliderValue(amount)}
            style={{ '--valor': `${amount}%` } as React.CSSProperties}
          />
          <div className="deslizante__marcas" aria-hidden="true">
            {MARKS.map((m) => (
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
              value={typed}
              inputMode="numeric"
              pattern="[0-9]{1,3}"
              maxLength={3}
              autoComplete="off"
              enterKeyHint="done"
              disabled={saving}
              aria-invalid={!typedValid || undefined}
              aria-describedby={typedError ? 'folha-digitado-erro' : undefined}
              onChange={(ev) => type(ev.target.value)}
            />
            <span aria-hidden="true">%</span>
          </div>
          {typedError && (
            <p id="folha-digitado-erro" className="campo__erro">
              {typedError}
            </p>
          )}
        </div>

        {effect && (
          <p className="folha__efeito" aria-live="polite">
            {effect}
          </p>
        )}

        {error && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{error}</p>
          </div>
        )}

        <button
          type="submit"
          className="botao"
          disabled={saving || noChange || !typedValid}
          aria-busy={saving || undefined}
        >
          {saving ? T.saving : T.sheet.save(amount)}
        </button>

        <Link className="folha__link" href={`/obras/${projectId}/avanco/${stage.id}/historico`}>
          <IconeHistorico />
          {T.sheet.history}
        </Link>
      </form>
    </dialog>
  );
}
