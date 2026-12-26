'use client';

import Link from 'next/link';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { AlertIcon, ErrorIcon, CheckIcon, BackIcon } from '@/app/icons';
import { formatReais, reaisToCents } from '@/lib/money';
import { changeProject, createProject, type ProjectState } from './actions';
import type { ProjectField } from './validation';
import { SignOutOfAccount } from '../sign-out-button';
import { ProInvitation } from '@/app/plans/pro-invite';
import { INVITATIONS } from '@/app/plans/helpers';
import { projects as T } from '@/i18n/pt-BR/projects';

type Amounts = Record<ProjectField, string>;

interface State extends ProjectState {
  /** It did not reach the server or the server failed: the fields keep what was typed. */
  failure?: boolean;
  amounts?: Amounts;
  /** Changes on each submit, so the form comes back with the typed values. */
  attempt: number;
}

function formAmounts(form: FormData): Amounts {
  const text = (name: string) => String(form.get(name) ?? '');
  return {
    nome: text('nome'),
    inicio: text('inicio'),
    endereco: text('endereco'),
    valorPrevisto: text('valorPrevisto'),
  };
}

/** For the Pro invitation, when the plan does not allow creating another project. */
export interface FormPlan {
  trialUsed: boolean;
  canSubscribe: boolean;
}

export type FormProps =
  | { mode: 'criar'; initialAmounts: Amounts; noticeArchived?: boolean; plan: FormPlan }
  | { mode: 'editar'; initialAmounts: Amounts; projectId: string };

const TEXTS = {
  criar: {
    titulo: T.form.create.title,
    sub: T.form.create.sub,
    botao: T.form.create.submit,
    enviando: T.form.create.submitting,
    falha: T.form.create.failureTitle,
  },
  editar: {
    titulo: T.form.edit.title,
    sub: null,
    botao: T.form.edit.submit,
    enviando: T.form.edit.submitting,
    falha: T.form.edit.failureTitle,
  },
} as const;

export function ProjectForm(props: FormProps) {
  const texts = TEXTS[props.mode];
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const discardRef = useRef<HTMLDialogElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const [changed, setChanged] = useState(false);

  const [state, send, sending] = useActionState(
    async (previous: State, form: FormData): Promise<State> => {
      const amounts = formAmounts(form);
      const attempt = previous.attempt + 1;
      try {
        const response =
          props.mode === 'criar' ? await createProject({}, form) : await changeProject({}, form);
        return { ...response, amounts, attempt };
      } catch (error) {
        //         // The redirect after saving arrives as a Next exception: let it through.
        unstable_rethrow(error);
        return { failure: true, amounts, attempt };
      }
    },
    { attempt: 0 },
  );

  const amounts = state.amounts ?? props.initialAmounts;
  const errors = state.errors ?? {};
  const limit = state.limit;
  //   // The invitation opens on each submit refused by the limit; closing only counts for that submit.
  const [inviteClosedAt, setInviteClosedAt] = useState(0);
  const inviteOpen = props.mode === 'criar' && !!limit && inviteClosedAt !== state.attempt;

  //   // Focus on the first field with an error, or on the failure notice.
  useEffect(() => {
    if (state.attempt === 0) return;
    const target = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    target?.focus();
  }, [state]);

  function formatAmountOnLeave(event: React.FocusEvent<HTMLInputElement>) {
    const cents = reaisToCents(event.currentTarget.value);
    if (cents !== undefined && cents > 0) event.currentTarget.value = formatReais(cents);
  }

  function back() {
    if (props.mode !== 'editar') return;
    if (changed) {
      discardRef.current?.showModal();
      //       // Focus starts on the option that loses nothing.
      continueRef.current?.focus();
    } else router.push(`/obras/${props.projectId}/dados`);
  }

  const WITH_HELP: ProjectField[] = ['nome', 'inicio', 'valorPrevisto'];
  const field = (name: ProjectField) => ({
    id: `obra-${name}`,
    name,
    defaultValue: amounts[name],
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby':
      [errors[name] ? `obra-${name}-erro` : null, WITH_HELP.includes(name) ? `obra-${name}-ajuda` : null]
        .filter(Boolean)
        .join(' ') || undefined,
  });

  const fieldError = (name: ProjectField) =>
    errors[name] ? (
      <span id={`obra-${name}-erro`} className="campo__erro">
        <ErrorIcon />
        {errors[name]}
      </span>
    ) : null;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        {props.mode === 'editar' && (
          <button type="button" className="botao-icone" aria-label={T.form.backToData} onClick={back}>
            <BackIcon />
          </button>
        )}
        <div className="cabecalho-tela__texto">
          <h1>{texts.titulo}</h1>
          {texts.sub && <p className="cabecalho-tela__sub">{texts.sub}</p>}
        </div>
        {props.mode === 'criar' && <SignOutOfAccount format="cabecalho" />}
      </header>

      <div className="pilha">
        {props.mode === 'criar' && props.noticeArchived && !state.attempt && (
          <div className="aviso aviso--sucesso" role="status">
            <CheckIcon />
            <p>{T.form.archivedNotice}</p>
          </div>
        )}
        {state.error && !limit && (
          <div className="aviso aviso--erro" role="alert">
            <ErrorIcon />
            <p>{state.error}</p>
          </div>
        )}
        {state.failure && (
          <div className="aviso aviso--erro" role="alert">
            <ErrorIcon />
            <div>
              <p className="aviso__titulo">{texts.falha}</p>
              <p>{T.form.failureBody}</p>
            </div>
          </div>
        )}
        {limit && (
          <div className="aviso aviso--alerta" role="alert">
            <AlertIcon />
            <div>
              <p className="aviso__titulo">{INVITATIONS.obras.title}</p>
              <p>{INVITATIONS.obras.text}</p>
            </div>
          </div>
        )}

        <form
          key={state.attempt}
          ref={formRef}
          action={send}
          noValidate
          onChange={() => setChanged(true)}
          aria-busy={sending || undefined}
        >
          {props.mode === 'editar' && <input type="hidden" name="id" value={props.projectId} />}
          <fieldset className="pilha" disabled={sending}>
            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-nome">
                {T.form.nameLabel}
              </label>
              <input
                {...field('nome')}
                className="campo__entrada"
                maxLength={200}
                placeholder={T.form.namePlaceholder}
                autoComplete="off"
              />
              <span id="obra-nome-ajuda" className="campo__ajuda">
                {T.form.nameHelp}
              </span>
              {fieldError('nome')}
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-inicio">
                {T.form.startLabel}
              </label>
              <input {...field('inicio')} className="campo__entrada" type="date" />
              <span id="obra-inicio-ajuda" className="campo__ajuda">
                {T.form.startHelp}
              </span>
              {fieldError('inicio')}
            </div>

            <div className="separador">
              <span className="card__rotulo">{T.form.optionalDivider}</span>
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-endereco">
                {T.form.addressLabel}
              </label>
              <input
                {...field('endereco')}
                className="campo__entrada"
                maxLength={200}
                autoComplete="street-address"
              />
              {fieldError('endereco')}
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-valorPrevisto">
                {T.form.expectedValueLabel}
              </label>
              <input
                {...field('valorPrevisto')}
                className="campo__entrada campo__entrada--valor"
                inputMode="decimal"
                autoComplete="off"
                onBlur={formatAmountOnLeave}
              />
              <span id="obra-valorPrevisto-ajuda" className="campo__ajuda">
                {T.form.expectedValueHelp}
              </span>
              {fieldError('valorPrevisto')}
            </div>
          </fieldset>

          <div className="barra-acoes">
            {limit ? (
              <Link className="botao botao--secundario" href="/obras">
                {T.form.seeProjects}
              </Link>
            ) : (
              <button type="submit" className="botao" disabled={sending} aria-busy={sending || undefined}>
                {sending ? texts.enviando : texts.botao}
              </button>
            )}
          </div>
        </form>
      </div>

      {inviteOpen && (
        <ProInvitation
          reason="obras"
          trialUsed={props.plan.trialUsed}
          canSubscribe={props.plan.canSubscribe}
          secondary={{ label: T.form.archiveOne, href: '/obras' }}
          onClose={() => setInviteClosedAt(state.attempt)}
        />
      )}

      {props.mode === 'editar' && (
        <dialog ref={discardRef} className="dialogo" aria-labelledby="descartar-titulo">
          <div className="pilha">
            <h2 id="descartar-titulo">{T.form.discardTitle}</h2>
            <p>{T.form.discardBody}</p>
            <button
              type="button"
              className="botao botao--perigo"
              onClick={() => router.push(`/obras/${props.projectId}/dados`)}
            >
              {T.form.discard}
            </button>
            <button
              type="button"
              ref={continueRef}
              className="botao botao--secundario"
              onClick={() => discardRef.current?.close()}
            >
              {T.form.keepEditing}
            </button>
          </div>
        </dialog>
      )}
    </main>
  );
}
