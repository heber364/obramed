'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeAlerta, IconeCompartilhar, IconeErro, IconeFechar, IconeOk, IconeRelogio } from '@/app/icons';
import { ownerLink as T } from '@/i18n/pt-BR/owner-link';
import { gerarLink, revogarLink } from './actions';
import {
  linkDoWhatsApp,
  mensagemParaODono,
  textoDaValidade,
  textoDoVencido,
  type LinkDaTela,
} from './link-helpers';

type Atual = LinkDaTela & { vencido: boolean };

type Estado =
  | { fase: 'inicial'; erro?: 'gerar' | 'revogar' }
  | { fase: 'pronto'; url: string; link: LinkDaTela; erro?: 'revogar' }
  | { fase: 'revogado'; erro?: 'gerar' };

const VALIDADES = [
  { valor: '90_dias', rotulo: T.validities.days90 },
  { valor: '30_dias', rotulo: T.validities.days30 },
  { valor: 'ate_arquivar', rotulo: T.validities.untilArchived, detalhe: T.validities.untilArchivedDetail },
] as const;

export function LinkDoDono({
  obraId,
  nomeDaObra,
  atual,
}: {
  obraId: string;
  nomeDaObra: string;
  atual: Atual | undefined;
}) {
  const dialogoRef = useRef<HTMLDialogElement>(null);
  const cancelarRef = useRef<HTMLButtonElement>(null);

  // Uma ação só para gerar e revogar: o token gerado vive só neste estado e
  // some ao sair da tela. Não dá para mostrar de novo, porque o banco guarda
  // só o hash.
  const [estado, agir, ocupado] = useActionState(
    async (anterior: Estado, form: FormData): Promise<Estado> => {
      if (form.get('acao') === 'revogar') {
        try {
          const r = await revogarLink(obraId);
          if (r.ok) {
            dialogoRef.current?.close();
            return { fase: 'revogado' };
          }
        } catch {
          // cai na falha abaixo
        }
        return anterior.fase === 'pronto'
          ? { ...anterior, erro: 'revogar' }
          : { fase: 'inicial', erro: 'revogar' };
      }
      try {
        const r = await gerarLink(form);
        if (r.ok) return { fase: 'pronto', url: r.url, link: r.link };
      } catch {
        // cai na falha abaixo
      }
      return anterior.fase === 'revogado'
        ? { fase: 'revogado', erro: 'gerar' }
        : { fase: 'inicial', erro: 'gerar' };
    },
    { fase: 'inicial' },
  );

  function abrirRevogar() {
    dialogoRef.current?.showModal();
    cancelarRef.current?.focus();
  }

  const ativo = estado.fase === 'inicial' && atual && !atual.vencido ? atual : undefined;
  const vencido = estado.fase === 'inicial' && atual?.vencido ? atual : undefined;
  const temLinkParaRevogar = estado.fase === 'pronto' || ativo !== undefined;

  return (
    <div className="pilha">
      {estado.fase === 'pronto' ? (
        <LinkPronto url={estado.url} link={estado.link} nomeDaObra={nomeDaObra} />
      ) : (
        <>
          {estado.fase === 'revogado' && (
            <div className="aviso aviso--sucesso" role="status">
              <IconeOk />
              <p>{T.revoked}</p>
            </div>
          )}

          {vencido && (
            <div className="aviso aviso--alerta">
              <IconeAlerta />
              <div>
                <p>
                  <strong>{textoDoVencido(vencido)}</strong>
                </p>
                <p>{T.expiredHint}</p>
              </div>
            </div>
          )}

          {ativo ? (
            <section className="card" aria-labelledby="link-ativo-titulo">
              <p className="card__rotulo" id="link-ativo-titulo">
                {T.active}
              </p>
              <p className="ajuda-com-icone">
                <IconeRelogio />
                {textoDaValidade(ativo)}
              </p>
              <p className="card__legenda">{T.onlyOnce}</p>
            </section>
          ) : (
            !vencido && <p>{T.invite}</p>
          )}

          <OQueODonoVe />

          <form action={agir} className="pilha">
            <input type="hidden" name="acao" value="gerar" />
            <input type="hidden" name="obraId" value={obraId} />
            <fieldset className="pilha grupo-escolhas">
              <legend>{T.validFor}</legend>
              {VALIDADES.map((v, i) => (
                <label key={v.valor} className="escolha-radio">
                  <input type="radio" name="validade" value={v.valor} defaultChecked={i === 0} />
                  <span>
                    {v.rotulo}
                    {'detalhe' in v && <span className="escolha__detalhe"> · {v.detalhe}</span>}
                  </span>
                </label>
              ))}
            </fieldset>

            {estado.erro === 'gerar' && (
              <div className="aviso aviso--erro" role="alert">
                <IconeErro />
                <p>{T.generateFailed}</p>
              </div>
            )}

            <button type="submit" className="botao" disabled={ocupado} aria-busy={ocupado || undefined}>
              {ocupado
                ? T.generating
                : estado.erro === 'gerar'
                  ? T.retry
                  : ativo || vencido || estado.fase === 'revogado'
                    ? T.generateNew
                    : T.generate}
            </button>
          </form>
        </>
      )}

      {temLinkParaRevogar && (
        <section className="zona-perigo" aria-labelledby="revogar-titulo">
          <h2 id="revogar-titulo">{T.revokeTitle}</h2>
          <p>{T.revokeHint}</p>
          <button type="button" className="botao botao--perigo" onClick={abrirRevogar}>
            {T.revokeButton}
          </button>
        </section>
      )}

      <dialog ref={dialogoRef} className="dialogo" aria-labelledby="dialogo-revogar-titulo">
        <form action={agir} className="pilha">
          <input type="hidden" name="acao" value="revogar" />
          <h2 id="dialogo-revogar-titulo">{T.revokeDialogTitle}</h2>
          <p>{T.revokeDialogBody}</p>
          <p>{T.revokeDialogHint}</p>
          {estado.erro === 'revogar' && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>{T.revokeFailed}</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={ocupado}
            aria-busy={ocupado || undefined}
          >
            {ocupado ? T.revoking : T.revokeButton}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={ocupado}
            onClick={() => dialogoRef.current?.close()}
          >
            {T.cancel}
          </button>
        </form>
      </dialog>
    </div>
  );
}

function OQueODonoVe() {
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

function LinkPronto({ url, link, nomeDaObra }: { url: string; link: LinkDaTela; nomeDaObra: string }) {
  const [copiado, setCopiado] = useState(false);
  const saidaRef = useRef<HTMLOutputElement>(null);
  const mensagem = mensagemParaODono(nomeDaObra, url);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 3000);
    return () => clearTimeout(t);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
    } catch {
      // Sem permissão de área de transferência: seleciona o texto para a
      // pessoa copiar na mão.
      const saida = saidaRef.current;
      if (saida) window.getSelection()?.selectAllChildren(saida);
    }
  }

  async function compartilhar(evento: React.MouseEvent<HTMLAnchorElement>) {
    if (typeof navigator.share !== 'function') return;
    evento.preventDefault();
    try {
      await navigator.share({ text: mensagem });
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
          <output ref={saidaRef} className="campo-link__saida" aria-labelledby="link-da-obra-rotulo">
            {url}
          </output>
          <button
            type="button"
            className={`botao campo-link__botao${copiado ? ' campo-link__botao--copiado' : ''}`}
            onClick={copiar}
          >
            {copiado ? (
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
          {textoDaValidade(link)}
        </p>
        <p className="so-leitor" aria-live="polite">
          {copiado ? T.copiedAnnouncement : ''}
        </p>
      </div>

      <a className="card__link" href={url} target="_blank" rel="noopener noreferrer">
        {T.preview}
      </a>

      <div className="barra-acoes">
        <a
          className="botao"
          href={linkDoWhatsApp(mensagem)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={compartilhar}
        >
          <IconeCompartilhar />
          {T.whatsapp}
        </a>
      </div>
    </>
  );
}
