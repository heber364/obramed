'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeAlerta, IconeCompartilhar, IconeErro, IconeFechar, IconeOk, IconeRelogio } from '@/app/icons';
import { ownerLink as T } from '@/i18n/pt-BR/owner-link';
import { generateLink, revokeLink } from './actions';
import { whatsAppLink, messageToOwner, validityText, expiredText, type ScreenLink } from './link-helpers';

type Current = ScreenLink & { expired: boolean };

type State =
  | { phase: 'inicial'; error?: 'gerar' | 'revogar' }
  | { phase: 'pronto'; url: string; link: ScreenLink; error?: 'revogar' }
  | { phase: 'revogado'; error?: 'gerar' };

const VALIDITIES = [
  { value: '90_dias', label: T.validities.days90 },
  { value: '30_dias', label: T.validities.days30 },
  { value: 'ate_arquivar', label: T.validities.untilArchived, detail: T.validities.untilArchivedDetail },
] as const;

export function OwnerLink({
  projectId,
  projectName,
  current,
}: {
  projectId: string;
  projectName: string;
  current: Current | undefined;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  //   // One action to generate and revoke: the generated token lives only in this state and
  //   // goes away on leaving the screen. It cannot be shown again, because the database keeps
  //   // only the hash.
  const [state, act, busy] = useActionState(
    async (previous: State, form: FormData): Promise<State> => {
      if (form.get('acao') === 'revogar') {
        try {
          const r = await revokeLink(projectId);
          if (r.ok) {
            dialogRef.current?.close();
            return { phase: 'revogado' };
          }
        } catch {
          // cai na falha abaixo
        }
        return previous.phase === 'pronto'
          ? { ...previous, error: 'revogar' }
          : { phase: 'inicial', error: 'revogar' };
      }
      try {
        const r = await generateLink(form);
        if (r.ok) return { phase: 'pronto', url: r.url, link: r.link };
      } catch {
        // cai na falha abaixo
      }
      return previous.phase === 'revogado'
        ? { phase: 'revogado', error: 'gerar' }
        : { phase: 'inicial', error: 'gerar' };
    },
    { phase: 'inicial' },
  );

  function openRevoke() {
    dialogRef.current?.showModal();
    cancelRef.current?.focus();
  }

  const active = state.phase === 'inicial' && current && !current.expired ? current : undefined;
  const expired = state.phase === 'inicial' && current?.expired ? current : undefined;
  const hasLinkToRevoke = state.phase === 'pronto' || active !== undefined;

  return (
    <div className="pilha">
      {state.phase === 'pronto' ? (
        <ReadyLink url={state.url} link={state.link} projectName={projectName} />
      ) : (
        <>
          {state.phase === 'revogado' && (
            <div className="aviso aviso--sucesso" role="status">
              <IconeOk />
              <p>{T.revoked}</p>
            </div>
          )}

          {expired && (
            <div className="aviso aviso--alerta">
              <IconeAlerta />
              <div>
                <p>
                  <strong>{expiredText(expired)}</strong>
                </p>
                <p>{T.expiredHint}</p>
              </div>
            </div>
          )}

          {active ? (
            <section className="card" aria-labelledby="link-ativo-titulo">
              <p className="card__rotulo" id="link-ativo-titulo">
                {T.active}
              </p>
              <p className="ajuda-com-icone">
                <IconeRelogio />
                {validityText(active)}
              </p>
              <p className="card__legenda">{T.onlyOnce}</p>
            </section>
          ) : (
            !expired && <p>{T.invite}</p>
          )}

          <OwnerView />

          <form action={act} className="pilha">
            <input type="hidden" name="acao" value="gerar" />
            <input type="hidden" name="obraId" value={projectId} />
            <fieldset className="pilha grupo-escolhas">
              <legend>{T.validFor}</legend>
              {VALIDITIES.map((v, i) => (
                <label key={v.value} className="escolha-radio">
                  <input type="radio" name="validade" value={v.value} defaultChecked={i === 0} />
                  <span>
                    {v.label}
                    {'detail' in v && <span className="escolha__detalhe"> · {v.detail}</span>}
                  </span>
                </label>
              ))}
            </fieldset>

            {state.error === 'gerar' && (
              <div className="aviso aviso--erro" role="alert">
                <IconeErro />
                <p>{T.generateFailed}</p>
              </div>
            )}

            <button type="submit" className="botao" disabled={busy} aria-busy={busy || undefined}>
              {busy
                ? T.generating
                : state.error === 'gerar'
                  ? T.retry
                  : active || expired || state.phase === 'revogado'
                    ? T.generateNew
                    : T.generate}
            </button>
          </form>
        </>
      )}

      {hasLinkToRevoke && (
        <section className="zona-perigo" aria-labelledby="revogar-titulo">
          <h2 id="revogar-titulo">{T.revokeTitle}</h2>
          <p>{T.revokeHint}</p>
          <button type="button" className="botao botao--perigo" onClick={openRevoke}>
            {T.revokeButton}
          </button>
        </section>
      )}

      <dialog ref={dialogRef} className="dialogo" aria-labelledby="dialogo-revogar-titulo">
        <form action={act} className="pilha">
          <input type="hidden" name="acao" value="revogar" />
          <h2 id="dialogo-revogar-titulo">{T.revokeDialogTitle}</h2>
          <p>{T.revokeDialogBody}</p>
          <p>{T.revokeDialogHint}</p>
          {state.error === 'revogar' && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>{T.revokeFailed}</p>
            </div>
          )}
          <button type="submit" className="botao botao--perigo" disabled={busy} aria-busy={busy || undefined}>
            {busy ? T.revoking : T.revokeButton}
          </button>
          <button
            ref={cancelRef}
            type="button"
            className="botao botao--secundario"
            disabled={busy}
            onClick={() => dialogRef.current?.close()}
          >
            {T.cancel}
          </button>
        </form>
      </dialog>
    </div>
  );
}

function OwnerView() {
  return (
    <section className="card o-dono-ve" aria-label={T.sees.label}>
      <div>
        <p className="card__rotulo">{T.sees.title}</p>
        <ul className="lista-marcada">
          <li>
            <IconeOk /> {T.sees.progress}
          </li>
          <li>
            <IconeOk /> {T.sees.spent}
          </li>
          <li>
            <IconeOk /> {T.sees.diary}
          </li>
        </ul>
      </div>
      <div>
        <p className="card__rotulo">{T.sees.notTitle}</p>
        <ul className="lista-marcada lista-marcada--nao">
          <li>
            <IconeFechar /> {T.sees.entries}
          </li>
          <li>
            <IconeFechar /> {T.sees.address}
          </li>
        </ul>
      </div>
    </section>
  );
}

function ReadyLink({ url, link, projectName }: { url: string; link: ScreenLink; projectName: string }) {
  const [copied, setCopied] = useState(false);
  const exitRef = useRef<HTMLOutputElement>(null);
  const message = messageToOwner(projectName, url);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 3000);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      //       // No clipboard permission: selects the text so the
      //       // person copies it by hand.
      const exit = exitRef.current;
      if (exit) window.getSelection()?.selectAllChildren(exit);
    }
  }

  async function share(event: React.MouseEvent<HTMLAnchorElement>) {
    if (typeof navigator.share !== 'function') return;
    event.preventDefault();
    try {
      await navigator.share({ text: message });
    } catch {
      // A pessoa fechou o compartilhamento: nada a fazer.
    }
  }

  return (
    <>
      <div className="aviso aviso--sucesso" role="status">
        <IconeOk />
        <p>{T.ready}</p>
      </div>

      <div className="campo">
        <span className="campo__rotulo" id="link-da-obra-rotulo">
          {T.linkLabel}
        </span>
        <div className="campo-link">
          <output ref={exitRef} className="campo-link__saida" aria-labelledby="link-da-obra-rotulo">
            {url}
          </output>
          <button
            type="button"
            className={`botao campo-link__botao${copied ? ' campo-link__botao--copiado' : ''}`}
            onClick={copy}
          >
            {copied ? (
              <>
                <IconeOk /> {T.copied}
              </>
            ) : (
              T.copy
            )}
          </button>
        </div>
        <p className="ajuda-com-icone">
          <IconeRelogio />
          {validityText(link)}
        </p>
        <p className="so-leitor" aria-live="polite">
          {copied ? T.copiedAnnouncement : ''}
        </p>
      </div>

      <a className="card__link" href={url} target="_blank" rel="noopener noreferrer">
        {T.preview}
      </a>

      <div className="barra-acoes">
        <a
          className="botao"
          href={whatsAppLink(message)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={share}
        >
          <IconeCompartilhar />
          {T.whatsapp}
        </a>
      </div>
    </>
  );
}
