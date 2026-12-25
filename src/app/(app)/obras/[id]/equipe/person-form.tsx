'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconeErro, IconeFechar, IconeOk } from '@/app/icons';
import { FUNCAO_OUTRA, funcaoNaTela } from '@/app/(app)/equipe/validation';
import { JOB_TITLE_MAX, SUGGESTED_JOB_TITLES, NAME_MAX } from '@/domain/rules/crew';
import { team as T } from '@/i18n/pt-BR/team';
import { saveMember, type MemberState } from './actions';
import { inCrew, type Origin } from './crew-helpers';
import { RemoveFromCrew } from './remove-from-crew';

interface State extends MemberState {
  failure?: boolean;
  attempt: number;
}

const OPTIONS = [...SUGGESTED_JOB_TITLES, FUNCAO_OUTRA] as const;

function optionLabel(option: string): string {
  return option === FUNCAO_OUTRA ? T.form.other : option;
}

/**
 * "Nova pessoa" and "Editar" of the crew (#73, D2-pessoa and D2-pessoa-erro). The
 * fields keep what was typed if the submit fails.
 */
export function MemberForm({
  projectId,
  projectName,
  from,
  member,
  notice,
}: {
  projectId: string;
  projectName: string;
  from: Origin;
  member?: { id: string; name: string; jobTitle: string };
  notice?: string;
}) {
  const initial = member ? funcaoNaTela(member.jobTitle) : { funcao: '', funcaoOutra: '' };
  const [name, setName] = useState(member?.name ?? '');
  const [jobTitle, setJobTitle] = useState(initial.funcao);
  const [otherJobTitle, setJobTitleOther] = useState(initial.funcaoOutra);
  const nameRef = useRef<HTMLInputElement>(null);
  const jobTitleRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const otherRef = useRef<HTMLInputElement>(null);

  const [state, send, sending] = useActionState(
    async (previous: State, form: FormData): Promise<State> => {
      const attempt = previous.attempt + 1;
      try {
        return { ...(await saveMember({}, form)), attempt };
      } catch (error) {
        unstable_rethrow(error);
        return { failure: true, attempt };
      }
    },
    { attempt: 0 },
  );

  useEffect(() => {
    const errors = state.errors;
    if (!errors) return;
    if (errors.nome) nameRef.current?.focus();
    else if (errors.funcao) jobTitleRefs.current[0]?.focus();
    else if (errors.funcaoOutra) otherRef.current?.focus();
  }, [state]);

  function keyOnJobTitle(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const current = OPTIONS.findIndex((o) => o === jobTitle);
    const next = (current + step + OPTIONS.length) % OPTIONS.length;
    setJobTitle(OPTIONS[next]!);
    jobTitleRefs.current[next]?.focus();
  }

  const errors = state.errors ?? {};
  const generalError = state.failure ? T.errors.failed : state.error;
  const list = inCrew(projectId, '', from);
  const chosen = OPTIONS.findIndex((o) => o === jobTitle);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{member ? T.form.editTitle : T.form.newTitle}</h1>
          <p className="cabecalho-tela__sub">{projectName}</p>
        </div>
        <Link className="botao-icone" href={list} aria-label={T.form.closeWithoutSaving}>
          <IconeFechar />
        </Link>
      </header>

      <form action={send} noValidate aria-busy={sending || undefined} className="pilha">
        {notice && !generalError && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{notice}</p>
          </div>
        )}
        {generalError && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{generalError}</p>
          </div>
        )}

        <input type="hidden" name="obraId" value={projectId} />
        {member && <input type="hidden" name="pessoaId" value={member.id} />}
        {from && <input type="hidden" name="de" value={from} />}
        <input type="hidden" name="funcao" value={jobTitle} />

        <fieldset className="pilha" disabled={sending}>
          <legend className="so-leitor">{T.form.legend}</legend>

          <div className="campo">
            <label className="campo__rotulo" htmlFor="pessoa-nome">
              {T.form.name}
            </label>
            <input
              ref={nameRef}
              id="pessoa-nome"
              name="nome"
              className="campo__entrada"
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="next"
              maxLength={NAME_MAX}
              placeholder={T.form.namePlaceholder}
              value={name}
              aria-required="true"
              aria-invalid={errors.nome ? true : undefined}
              aria-describedby={`pessoa-nome-ajuda${errors.nome ? ' pessoa-erro-nome' : ''}`}
              onChange={(e) => setName(e.currentTarget.value)}
            />
            {errors.nome && (
              <p id="pessoa-erro-nome" className="campo__erro">
                {errors.nome}
              </p>
            )}
            <p id="pessoa-nome-ajuda" className="campo__ajuda">
              {T.form.nameHint}
            </p>
          </div>

          <div className="campo">
            <p className="campo__rotulo" id="pessoa-funcao-rotulo">
              {T.form.role}
            </p>
            <div
              className="funcoes"
              role="radiogroup"
              aria-labelledby="pessoa-funcao-rotulo"
              aria-required="true"
              aria-invalid={errors.funcao ? true : undefined}
              aria-describedby={errors.funcao ? 'pessoa-erro-funcao' : undefined}
              onKeyDown={keyOnJobTitle}
            >
              {OPTIONS.map((option, i) => (
                <button
                  key={option}
                  ref={(el) => {
                    jobTitleRefs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  className="funcoes__opcao"
                  aria-checked={option === jobTitle}
                  tabIndex={option === jobTitle || (chosen < 0 && i === 0) ? 0 : -1}
                  onClick={() => setJobTitle(option)}
                >
                  {optionLabel(option)}
                </button>
              ))}
            </div>
            {errors.funcao && (
              <p id="pessoa-erro-funcao" className="campo__erro">
                {errors.funcao}
              </p>
            )}
          </div>

          {jobTitle === FUNCAO_OUTRA && (
            <div className="campo">
              <label className="campo__rotulo" htmlFor="pessoa-funcao-outra">
                {T.form.whichRole}
              </label>
              <input
                ref={otherRef}
                id="pessoa-funcao-outra"
                name="funcao_outra"
                className="campo__entrada"
                autoComplete="off"
                maxLength={JOB_TITLE_MAX}
                placeholder={T.form.rolePlaceholder}
                value={otherJobTitle}
                aria-required="true"
                aria-invalid={errors.funcaoOutra ? true : undefined}
                aria-describedby={errors.funcaoOutra ? 'pessoa-erro-funcao-outra' : undefined}
                onChange={(e) => setJobTitleOther(e.currentTarget.value)}
              />
              {errors.funcaoOutra && (
                <p id="pessoa-erro-funcao-outra" className="campo__erro">
                  {errors.funcaoOutra}
                </p>
              )}
            </div>
          )}
        </fieldset>

        <div className={`barra-acoes barra-acoes--empilhada${member ? ' barra-acoes--antes-do-fim' : ''}`}>
          <button
            type="submit"
            name="depois"
            value="lista"
            className="botao"
            disabled={sending}
            aria-busy={sending || undefined}
          >
            {sending ? T.form.saving : state.failure ? T.form.retry : T.form.save}
          </button>
          {!member && (
            <button
              type="submit"
              name="depois"
              value="outra"
              className="botao botao--secundario"
              disabled={sending}
            >
              {T.form.saveAndAddAnother}
            </button>
          )}
        </div>
      </form>

      {member && <RemoveFromCrew projectId={projectId} memberId={member.id} name={member.name} from={from} />}
    </main>
  );
}
