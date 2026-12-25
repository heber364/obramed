'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ConviteDoPro } from '@/app/plans/pro-invite';
import { SeloPro } from '@/app/plans/pro-badge';
import { IconeAvancar, IconeCompartilhar, IconeFechar, IconeRelatorio } from '@/app/icons';
import { dailyLog } from '@/i18n/pt-BR/daily-log';

const T = dailyLog.share;

export interface ShareProps {
  projectId: string;
  /** YYYY-MM-DD of the open day. */
  date: string;
  /** "15/12": where the link opens. */
  shortDay: string;
  /** Active, unexpired owner link, with the date it expires ("16/03/2027"); null when there is none. */
  linkValidUntil: string | null;
  pro: boolean;
  trialUsed: boolean;
  canSubscribe: boolean;
}

/**
 * "Compartilhar este dia" button in the header of the open day and the sheet it
 * opens (#74, boards D2-compartilhar, -free and -sem-link). The owner link works
 * on Free and Pro. The PDF is Pro: on Free the option is dashed with the
 * badge and opens the invitation. The server refuses the PDF to anyone who is not Pro.
 */
export function ShareDiary(props: ShareProps) {
  const [open, setOpen] = useState(false);
  const [invite, setInvite] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="botao-icone"
        aria-label={T.button}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <IconeCompartilhar />
      </button>
      {open && (
        <ShareSheet
          {...props}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
          onInvite={() => {
            setOpen(false);
            setInvite(true);
          }}
        />
      )}
      {invite && (
        <ConviteDoPro
          motivo="pdf"
          testeUsado={props.trialUsed}
          podeAssinar={props.canSubscribe}
          onFechar={() => {
            setInvite(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

export function ShareSheet({
  projectId,
  date,
  shortDay,
  linkValidUntil,
  pro,
  onClose,
  onInvite,
}: ShareProps & { onClose: () => void; onInvite: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  const linkRoute = `/obras/${projectId}/link-do-dono`;

  return (
    <dialog
      ref={dialog}
      className="folha compartilhar"
      aria-labelledby="compartilhar-titulo"
      onClose={onClose}
    >
      <div className="pilha">
        <div className="folha__topo">
          <h2 id="compartilhar-titulo" className="folha__titulo">
            {T.title}
          </h2>
          <button
            type="button"
            className="botao-icone"
            aria-label={T.close}
            onClick={() => dialog.current?.close()}
          >
            <IconeFechar />
          </button>
        </div>

        {linkValidUntil ? (
          <Link className="opcao-de-compartilhar" href={linkRoute}>
            <span className="opcao-de-compartilhar__icone">
              <IconeCompartilhar />
            </span>
            <span className="opcao-de-compartilhar__texto">
              <strong>{T.link}</strong>
              <span>{T.linkDescription(shortDay)}</span>
              <span className="opcao-de-compartilhar__nota">{T.linkUntil(linkValidUntil)}</span>
            </span>
            <IconeAvancar />
          </Link>
        ) : (
          <div className="opcao-de-compartilhar opcao-de-compartilhar--sem-link">
            <span className="opcao-de-compartilhar__icone">
              <IconeCompartilhar />
            </span>
            <span className="opcao-de-compartilhar__texto">
              <strong>{T.link}</strong>
              <span>{T.noLink}</span>
              <Link className="card__link" href={linkRoute}>
                {T.createLink}
              </Link>
            </span>
          </div>
        )}

        {pro ? (
          <Link className="opcao-de-compartilhar" href={`/obras/${projectId}/diario/pdf?dia=${date}`}>
            <span className="opcao-de-compartilhar__icone">
              <IconeRelatorio />
            </span>
            <span className="opcao-de-compartilhar__texto">
              <strong>{T.pdf}</strong>
              <span>{T.pdfDescription}</span>
            </span>
            <IconeAvancar />
          </Link>
        ) : (
          <button
            type="button"
            className="opcao-de-compartilhar opcao-de-compartilhar--do-pro"
            aria-haspopup="dialog"
            onClick={onInvite}
          >
            <span className="opcao-de-compartilhar__icone">
              <IconeRelatorio />
            </span>
            <span className="opcao-de-compartilhar__texto">
              <strong>{T.pdf}</strong>
            </span>
            <SeloPro />
          </button>
        )}

        <p className="folha__sub">{pro ? T.noteWithPdf : T.noteWithoutPdf}</p>
      </div>
    </dialog>
  );
}
