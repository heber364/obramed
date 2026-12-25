'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { StarIcon, CloseIcon } from '@/app/icons';
import { plans as T } from '@/i18n/pt-BR/plans';
import { ProBadge } from './pro-badge';
import { invitationButton, INVITATIONS, PLAN_ROUTE, type InvitationReason } from './helpers';

export interface InvitationProps {
  reason: InvitationReason;
  /** The company already used the trial: the button says "Subscribe to Pro". */
  trialUsed: boolean;
  /** Only the owner subscribes. Admin and member see the text asking the person in charge. */
  canSubscribe: boolean;
  /** The bottom button. Without it, "Not now" remains, which only closes. */
  secondary?: { label: string; href: string };
  onClose: () => void;
}

/**
 * Pro invite: a sheet that slides up over the screen the person was on. It only opens
 * when the person taps something (design of issue 75). It is a modal <dialog>: focus
 * stays trapped inside and Esc closes.
 */
export function ProInvitation({
  reason: motivo,
  trialUsed: testeUsado,
  canSubscribe: podeAssinar,
  secondary: secundario,
  onClose: onClose,
}: InvitationProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const text = INVITATIONS[motivo];
  const idTitle = `convite-${motivo}-titulo`;
  const idText = `convite-${motivo}-texto`;

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="folha convite-do-pro"
      aria-labelledby={idTitle}
      aria-describedby={idText}
      onClose={onClose}
    >
      <div className="pilha">
        <div className="folha__topo">
          <div className="convite-do-pro__titulo">
            <ProBadge />
            <h2 id={idTitle} className="folha__titulo">
              {text.title}
            </h2>
          </div>
          <button
            type="button"
            className="botao-icone"
            aria-label={T.close}
            onClick={() => dialog.current?.close()}
          >
            <CloseIcon />
          </button>
        </div>
        <p id={idText}>{text.text}</p>
        {podeAssinar ? (
          <>
            <Link className="botao" href={PLAN_ROUTE}>
              <StarIcon />
              {invitationButton(testeUsado)}
            </Link>
            {secundario ? (
              <Link className="botao botao--secundario" href={secundario.href}>
                {secundario.label}
              </Link>
            ) : (
              <button
                type="button"
                className="botao botao--secundario"
                onClick={() => dialog.current?.close()}
              >
                {T.notNow}
              </button>
            )}
          </>
        ) : (
          <p className="convite-do-pro__pedir">{text.withoutPermission}</p>
        )}
      </div>
    </dialog>
  );
}
