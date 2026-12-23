'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ConviteDoPro } from '@/app/plans/pro-invite';
import { SeloPro } from '@/app/plans/pro-badge';
import { IconeAvancar, IconeCompartilhar, IconeFechar, IconeRelatorio } from '@/app/icons';
import { dailyLog } from '@/i18n/pt-BR/daily-log';

const T = dailyLog.share;

export interface PropsDoCompartilhar {
  obraId: string;
  /** AAAA-MM-DD do dia aberto. */
  data: string;
  /** "15/12": onde o link abre. */
  diaCurto: string;
  /** Link do dono ativo e não vencido, com a data em que vence ("16/03/2027"); null quando não tem. */
  linkValeAte: string | null;
  pro: boolean;
  testeUsado: boolean;
  podeAssinar: boolean;
}

/**
 * Botão "Compartilhar este dia" no cabeçalho do dia aberto e a folha que ele
 * abre (#74, boards D2-compartilhar, -free e -sem-link). O link do dono vale
 * no Grátis e no Pro. O PDF é do Pro: no Grátis a opção fica tracejada com o
 * selo e abre o convite. O servidor recusa o PDF a quem não é Pro.
 */
export function CompartilharODiario(props: PropsDoCompartilhar) {
  const [aberto, setAberto] = useState(false);
  const [convite, setConvite] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="botao-icone"
        aria-label={T.button}
        aria-haspopup="dialog"
        onClick={() => setAberto(true)}
      >
        <IconeCompartilhar />
      </button>
      {aberto && (
        <FolhaDeCompartilhar
          {...props}
          onFechar={() => {
            setAberto(false);
            botao.current?.focus();
          }}
          onConvite={() => {
            setAberto(false);
            setConvite(true);
          }}
        />
      )}
      {convite && (
        <ConviteDoPro
          motivo="pdf"
          testeUsado={props.testeUsado}
          podeAssinar={props.podeAssinar}
          onFechar={() => {
            setConvite(false);
            botao.current?.focus();
          }}
        />
      )}
    </>
  );
}

export function FolhaDeCompartilhar({
  obraId,
  data,
  diaCurto,
  linkValeAte,
  pro,
  onFechar,
  onConvite,
}: PropsDoCompartilhar & { onFechar: () => void; onConvite: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
  }, []);

  const rotaDoLink = `/obras/${obraId}/link-do-dono`;

  return (
    <dialog
      ref={dialogo}
      className="folha compartilhar"
      aria-labelledby="compartilhar-titulo"
      onClose={onFechar}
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
            onClick={() => dialogo.current?.close()}
          >
            <IconeFechar />
          </button>
        </div>

        {linkValeAte ? (
          <Link className="opcao-de-compartilhar" href={rotaDoLink}>
            <span className="opcao-de-compartilhar__icone">
              <IconeCompartilhar />
            </span>
            <span className="opcao-de-compartilhar__texto">
              <strong>{T.link}</strong>
              <span>{T.linkDescription(diaCurto)}</span>
              <span className="opcao-de-compartilhar__nota">{T.linkUntil(linkValeAte)}</span>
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
              <Link className="card__link" href={rotaDoLink}>
                {T.createLink}
              </Link>
            </span>
          </div>
        )}

        {pro ? (
          <Link className="opcao-de-compartilhar" href={`/obras/${obraId}/diario/pdf?dia=${data}`}>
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
            onClick={onConvite}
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
