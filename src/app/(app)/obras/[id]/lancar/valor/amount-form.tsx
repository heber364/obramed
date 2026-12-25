'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeApagar, IconeErro, IconeFechar, IconeVoltar } from '@/app/icons';
import type { Category, EntryType } from '@/domain/entities';
import { money as T } from '@/i18n/pt-BR/money';
import { formatReais } from '@/lib/money';
import { changeEntry, post, type EntryState } from '../../financeiro/actions';
import { CategoryIcon } from '../../category-icon';
import { usePostSheet } from '../entry-sheet';
import { applyKey, isKey, type Key } from '../keypad';
import { discardText } from '../sheet-format';
import { StageField, type StageFieldProps } from './stage-field';
import { EntryDate } from './entry-date';

interface State extends EntryState {
  /** It did not reach the server or the server failed. The typed amount stays. */
  failure?: boolean;
  attempt: number;
}

const KEYS: { key: Key; label?: string }[] = [
  { key: '1' },
  { key: '2' },
  { key: '3' },
  { key: '4' },
  { key: '5' },
  { key: '6' },
  { key: '7' },
  { key: '8' },
  { key: '9' },
  { key: '00', label: T.flow.doubleZero },
  { key: '0' },
  { key: 'apagar', label: T.flow.deleteLastDigit },
];

/** Entry being edited. Without this, the screen posts a new one. */
export interface Edit {
  id: string;
  amountCents: number;
  date: string;
  description: string | null;
  /** Saved type and category: changing the category is also a change. */
  type?: EntryType;
  category?: Category;
}

export interface AmountFormProps {
  projectId: string;
  type: EntryType;
  category: Category;
  categoryLabel: string;
  today: string;
  edit?: Edit;
  /** Campo Etapa (issue 105): só na despesa. */
  stage?: StageFieldProps;
}

/**
 * The amount of an entry (new or edited). On the own page it has the
 * header with back and ✕; inside the Post sheet (issue 117) the title and the
 * ✕ belong to the sheet, and the form tells the sheet when the person changed something.
 */
export function AmountForm({
  projectId,
  type,
  category,
  categoryLabel,
  today,
  edit,
  stage,
}: AmountFormProps) {
  const sheet = usePostSheet();
  const [cents, setCents] = useState(edit?.amountCents ?? 0);
  const [date, setDate] = useState(edit?.date ?? today);
  const [description, setDescription] = useState(edit?.description ?? '');
  const formRef = useRef<HTMLFormElement>(null);

  const dirty =
    cents !== (edit?.amountCents ?? 0) ||
    date !== (edit?.date ?? today) ||
    description !== (edit?.description ?? '') ||
    (edit?.category !== undefined && (edit.category !== category || edit.type !== type));
  const notice = discardText({ type, cents, editing: Boolean(edit) });
  useEffect(() => {
    sheet?.reportChange({ dirty, notice });
  }, [sheet, dirty, notice]);

  const [state, send, sending] = useActionState(
    async (previous: State, form: FormData): Promise<State> => {
      const attempt = previous.attempt + 1;
      try {
        const action = edit ? changeEntry : post;
        await sheet?.beforeSave();
        const response = { ...(await action({}, form)), attempt };
        sheet?.afterSave();
        return response;
      } catch (error) {
        //         // The redirect after saving arrives as a Next exception: let it through.
        unstable_rethrow(error);
        sheet?.afterSave();
        return { failure: true, attempt };
      }
    },
    { attempt: 0 },
  );

  //   // On edit, "trocar" leads to the category choice, which comes back to this screen;
  //   // back and close lead to the detail, without saving.
  const detail = edit && `/obras/${projectId}/financeiro/${edit.id}`;
  const switchCategory = edit
    ? `/obras/${projectId}/lancar?editar=${edit.id}&tipo=${type}`
    : `/obras/${projectId}/lancar${type === 'receita' ? '?tipo=receita' : ''}`;
  const backTo = detail ?? switchCategory;
  const closeTo = detail ?? `/obras/${projectId}/financeiro`;
  const zeroed = cents === 0;
  const sign = type === 'receita' ? '+' : '−';
  const typeName = type === 'receita' ? T.kind.income.lower : T.kind.expense.lower;

  //   // Physical keyboard: numbers, Backspace and Enter. Outside the description field.
  useEffect(() => {
    function onPress(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      //       // Inside another sheet (the stage choice, the discard notice), the
      //       // keys are its own. The Post sheet is this form's.
      if (
        target?.closest('input, textarea, select, dialog:not(.folha--lancar)') ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      if (sending) return;
      if (event.key === 'Backspace') {
        event.preventDefault();
        setCents((c) => applyKey(c, 'apagar'));
      } else if (isKey(event.key) && event.key !== 'apagar') {
        const key = event.key;
        setCents((c) => applyKey(c, key));
      } else if (event.key === 'Enter' && !zeroed) {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    }
    window.addEventListener('keydown', onPress);
    return () => window.removeEventListener('keydown', onPress);
  }, [sending, zeroed]);

  const error = state.failure ? T.flow.saveFailed : state.error;

  //   // On the own page, "trocar" is a plain link: with Next navigation, the category
  //   // route would be intercepted and would open the sheet over the page.
  const switchLink = sheet ? (
    <Link
      href={switchCategory}
      replace
      aria-label={T.flow.changeCategoryAria(categoryLabel)}
      onClick={(e) => {
        e.preventDefault();
        sheet.switchStep(switchCategory);
      }}
    >
      {T.flow.change}
    </Link>
  ) : (
    <a href={switchCategory} aria-label={T.flow.changeCategoryAria(categoryLabel)}>
      {T.flow.change}
    </a>
  );

  //   // Inside the sheet (bug from the 20/12 iPhone test), only the middle scrolls and
  //   // Save sits in a fixed footer, outside the scroll: the amount keypad is never
  //   // hidden behind the button, and the footer reserves the safe area.
  const body = (
    <>
      {error && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{error}</p>
        </div>
      )}

      {edit ? (
        <input type="hidden" name="id" value={edit.id} />
      ) : (
        <input type="hidden" name="obraId" value={projectId} />
      )}
      <input type="hidden" name="tipo" value={type} />
      <input type="hidden" name="categoria" value={category} />
      <input type="hidden" name="valorCentavos" value={String(cents)} />

      <p className="chip-escolhido">
        <CategoryIcon category={category} />
        <span>{categoryLabel}</span>
        {switchLink}
      </p>

      <div className="pilha pilha--estreita">
        <output
          className={`valor-saida${type === 'receita' ? ' valor-saida--entrada' : ''}`}
          aria-live="polite"
        >
          <span aria-hidden="true">{sign}</span>
          <span className="so-leitor">{T.detail.amountOf(typeName)} </span>
          <span className="card__cifrao">{T.currency}</span>
          {formatReais(cents)}
        </output>
        <p className="campo__ajuda">{zeroed ? T.flow.touchNumbers : T.flow.lastTwoAreCents}</p>
      </div>

      <fieldset className="pilha" disabled={sending}>
        <legend className="so-leitor">{T.flow.optional}</legend>
        <div className="opcionais">
          <EntryDate date={date} today={today} onSwitch={setDate} />
        </div>
        {type === 'despesa' && stage && <StageField {...stage} />}
        {state.errors?.etapaId && (
          <p className="campo__erro" role="alert">
            {state.errors.etapaId}
          </p>
        )}
        <div className="campo">
          <label className="campo__rotulo" htmlFor="lancamento-descricao">
            {T.flow.descriptionLabel}
          </label>
          <input
            id="lancamento-descricao"
            name="descricao"
            className="campo__entrada"
            maxLength={120}
            value={description}
            onChange={(e) => setDescription(e.currentTarget.value)}
            autoComplete="off"
            enterKeyHint="done"
          />
        </div>

        <div className="teclado-valor" role="group" aria-label={T.flow.keypadAria}>
          {KEYS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className="teclado-valor__tecla"
              aria-label={label}
              onClick={() => setCents((c) => applyKey(c, key))}
            >
              {key === 'apagar' ? <IconeApagar /> : key}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );

  const footer = (
    <div className="barra-acoes">
      <button type="submit" className="botao" disabled={zeroed || sending} aria-busy={sending || undefined}>
        {sending
          ? T.flow.saving
          : zeroed
            ? T.flow.typeAmount
            : state.failure
              ? T.retry
              : edit
                ? T.flow.saveChange
                : T.flow.save(typeName)}
      </button>
    </div>
  );

  const formElement = sheet ? (
    <form
      ref={formRef}
      action={send}
      noValidate
      aria-busy={sending || undefined}
      className="folha__formulario"
    >
      <div className="folha__rolagem pilha">{body}</div>
      {footer}
    </form>
  ) : (
    <form ref={formRef} action={send} noValidate aria-busy={sending || undefined} className="pilha">
      {body}
      {footer}
    </form>
  );

  if (sheet) return formElement;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={backTo}
          aria-label={edit ? T.flow.backWithoutSaving : T.flow.backToCategory}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>
            {edit
              ? T.flow.editTitle(typeName)
              : type === 'receita'
                ? T.kind.income.title
                : T.kind.expense.title}
          </h1>
        </div>
        <Link className="botao-icone" href={closeTo} aria-label={T.flow.closeWithoutSaving}>
          <IconeFechar />
        </Link>
      </header>
      {formElement}
    </main>
  );
}
