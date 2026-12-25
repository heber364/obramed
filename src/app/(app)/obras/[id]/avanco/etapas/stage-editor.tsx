'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import {
  IconeAlerta,
  IconeDescer,
  IconeErro,
  IconeLixeira,
  IconeMais,
  IconeOk,
  IconeSubir,
} from '@/app/icons';
import { MAX_STAGES, NAME_MAX, sumStatus } from '@/domain/rules/stages';
import { progress as T } from '@/i18n/pt-BR/progress';
import { saveStages, type StagesState } from '../actions';

interface SavedStage {
  id: string;
  name: string;
  weight: number;
  percentDone: number;
}

interface Row {
  /** Stable key for React and for focus; it is not sent to the server. */
  key: string;
  id: string | null;
  name: string;
  weight: string;
  percentDone: number;
}

let nextKey = 0;
const newKey = () => `nova-${(nextKey += 1)}`;

const weightOf = (text: string) => (/^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : 0);
const ordinal = T.editor.ordinal;
const nameOrStage = (l: Row, position: number) => l.name.trim() || T.editor.stageN(position + 1);

/**
 * Editable list of stages: arrows for the order (no dragging, which fails more
 * in the sun and with gloves), name, weight and trash. The sum of the weights stays
 * fixed in the footer, and Save is only enabled at 100%. The server checks everything again.
 */
export function StagesEditor({ projectId, stages }: { projectId: string; stages: readonly SavedStage[] }) {
  const [rows, setRows] = useState<Row[]>(() =>
    stages.length > 0
      ? stages.map((e) => ({
          key: e.id,
          id: e.id,
          name: e.name,
          weight: String(e.weight),
          percentDone: e.percentDone,
        }))
      : [{ key: newKey(), id: null, name: '', weight: '100', percentDone: 0 }],
  );
  const [lastWeight, setLastWeight] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [removing, setRemoving] = useState<Row | null>(null);
  const focusRef = useRef<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [state, send, saving] = useActionState(
    async (previous: StagesState, form: FormData): Promise<StagesState> => {
      try {
        return await saveStages({}, form);
      } catch (error) {
        // The redirect after saving arrives as a Next exception: let it through.
        unstable_rethrow(error);
        return { error: T.editor.saveFailed };
      }
    },
    {},
  );

  // After moving, adding or removing, focus goes to where the person is.
  useEffect(() => {
    if (focusRef.current) {
      document.getElementById(focusRef.current)?.focus();
      focusRef.current = null;
    }
  }, [rows]);

  useEffect(() => {
    if (removing) dialogRef.current?.showModal();
  }, [removing]);

  const sum = sumStatus(rows.map((l) => ({ weight: weightOf(l.weight) })));

  function change(key: string, field: 'nome' | 'peso', amount: string) {
    setRows((current) => current.map((l) => (l.key === key ? { ...l, [field]: amount } : l)));
    if (field === 'peso') setLastWeight(key);
  }

  function move(position: number, direction: -1 | 1) {
    const destination = position + direction;
    const row = rows[position];
    if (!row || destination < 0 || destination >= rows.length) return;
    const isNew = [...rows];
    isNew.splice(position, 1);
    isNew.splice(destination, 0, row);
    // At the edge, the arrow of the same direction goes out of reach; focus goes to the other.
    const atEdge = destination === 0 || destination === rows.length - 1;
    const arrow = atEdge ? (direction === -1 ? 'descer' : 'subir') : direction === -1 ? 'subir' : 'descer';
    focusRef.current = `${arrow}-${row.key}`;
    setRows(isNew);
    setAnnouncement(T.editor.movedTo(nameOrStage(row, destination), ordinal(destination + 1)));
  }

  function add() {
    const key = newKey();
    focusRef.current = `nome-${key}`;
    setRows((current) => [...current, { key, id: null, name: '', weight: '0', percentDone: 0 }]);
    setAnnouncement(T.editor.added);
  }

  function removeForGood(row: Row) {
    const position = rows.findIndex((l) => l.key === row.key);
    const neighbor = rows[position + 1] ?? rows[position - 1];
    focusRef.current = neighbor ? `nome-${neighbor.key}` : 'adicionar-etapa';
    setRows((current) => current.filter((l) => l.key !== row.key));
    setAnnouncement(T.editor.removed(nameOrStage(row, position)));
  }

  function askToRemove(row: Row) {
    // A stage still at 0% is removed right away; a started one, only with confirmation.
    if (row.percentDone > 0) setRemoving(row);
    else removeForGood(row);
  }

  function closeDialog() {
    dialogRef.current?.close();
    setRemoving(null);
  }

  const rowErrors = (position: number) => (state.errors ?? []).filter((e) => e.row === position);

  return (
    <form action={send} className="pilha">
      <input type="hidden" name="obraId" value={projectId} />
      <p>{T.editor.intro}</p>

      {state.error && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{state.error}</p>
        </div>
      )}

      <p className="so-leitor" aria-live="polite">
        {announcement}
      </p>

      <fieldset className="pilha" disabled={saving}>
        <legend className="so-leitor">{T.editor.legend}</legend>
        <ol className="editor-etapas">
          {rows.map((l, position) => {
            const name = nameOrStage(l, position);
            const errors = rowErrors(position);
            const nameError = errors.find((e) => e.field === 'nome');
            const weightError = errors.find((e) => e.field === 'peso');
            const invalidWeight = Boolean(weightError) || (!sum.ok && lastWeight === l.key);
            return (
              <li key={l.key} className="editor-etapas__linha">
                <input type="hidden" name="id" value={l.id ?? ''} />
                <div className="editor-etapas__setas">
                  <button
                    type="button"
                    id={`subir-${l.key}`}
                    className="editor-etapas__seta"
                    aria-label={T.editor.up(name)}
                    disabled={position === 0}
                    onClick={() => move(position, -1)}
                  >
                    <IconeSubir />
                  </button>
                  <button
                    type="button"
                    id={`descer-${l.key}`}
                    className="editor-etapas__seta"
                    aria-label={T.editor.down(name)}
                    disabled={position === rows.length - 1}
                    onClick={() => move(position, 1)}
                  >
                    <IconeDescer />
                  </button>
                </div>

                <div className="editor-etapas__nome">
                  <label className="so-leitor" htmlFor={`nome-${l.key}`}>
                    {T.editor.nameLabel(ordinal(position + 1))}
                  </label>
                  <input
                    id={`nome-${l.key}`}
                    className="campo__entrada"
                    name="nome"
                    value={l.name}
                    maxLength={NAME_MAX}
                    required
                    autoComplete="off"
                    placeholder={T.editor.namePlaceholder}
                    aria-invalid={nameError ? true : undefined}
                    aria-describedby={nameError ? `erro-nome-${l.key}` : undefined}
                    onChange={(ev) => change(l.key, 'nome', ev.target.value)}
                  />
                  {nameError && (
                    <p id={`erro-nome-${l.key}`} className="campo__erro">
                      {nameError.message}
                    </p>
                  )}
                </div>

                <div className="editor-etapas__peso">
                  <label className="so-leitor" htmlFor={`peso-${l.key}`}>
                    {T.editor.weightLabel(name)}
                  </label>
                  <input
                    id={`peso-${l.key}`}
                    className="campo__entrada"
                    name="peso"
                    value={l.weight}
                    inputMode="numeric"
                    pattern="[0-9]{1,3}"
                    maxLength={3}
                    required
                    autoComplete="off"
                    aria-invalid={invalidWeight || undefined}
                    aria-describedby={weightError ? `erro-peso-${l.key}` : 'soma-pesos'}
                    onChange={(ev) => change(l.key, 'peso', ev.target.value.replace(/\D/g, ''))}
                  />
                  <span aria-hidden="true">%</span>
                  {weightError && (
                    <p id={`erro-peso-${l.key}`} className="campo__erro">
                      {weightError.message}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className="botao-icone"
                  aria-label={T.editor.remove(name)}
                  onClick={() => askToRemove(l)}
                >
                  <IconeLixeira />
                </button>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          id="adicionar-etapa"
          className="botao botao--secundario"
          disabled={rows.length >= MAX_STAGES}
          onClick={add}
        >
          <IconeMais />
          {T.editor.add}
        </button>
      </fieldset>

      <div className="barra-acoes barra-acoes--soma">
        <div
          id="soma-pesos"
          className={`soma-pesos ${sum.ok ? 'soma-pesos--ok' : 'soma-pesos--erro'}`}
          role="status"
        >
          <span className="soma-pesos__rotulo">{T.editor.sum}</span>
          <span className="soma-pesos__total">
            {sum.ok && <IconeOk />}
            {sum.sum}%
          </span>
          {sum.notice && (
            <span className="soma-pesos__aviso">
              <IconeAlerta />
              {sum.notice}
            </span>
          )}
        </div>
        <button
          type="submit"
          className="botao"
          disabled={saving || !sum.ok || rows.length === 0}
          aria-busy={saving || undefined}
        >
          {saving ? T.saving : T.editor.save}
        </button>
      </div>

      <dialog
        ref={dialogRef}
        className="dialogo"
        aria-labelledby="dialogo-tirar-titulo"
        onClose={() => setRemoving(null)}
      >
        {removing && (
          <div className="pilha">
            <h2 id="dialogo-tirar-titulo">{T.editor.removeTitle(nameOrStage(removing, 0))}</h2>
            <p>{T.editor.removeBody(removing.percentDone, weightOf(removing.weight))}</p>
            <button
              type="button"
              className="botao botao--perigo"
              onClick={() => {
                const row = removing;
                closeDialog();
                removeForGood(row);
              }}
            >
              {T.editor.removeConfirm}
            </button>
            <button type="button" className="botao botao--secundario" autoFocus onClick={closeDialog}>
              {T.cancel}
            </button>
          </div>
        )}
      </dialog>
    </form>
  );
}
