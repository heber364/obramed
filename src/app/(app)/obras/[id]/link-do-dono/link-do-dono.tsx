'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeAlerta, IconeCompartilhar, IconeErro, IconeFechar, IconeOk, IconeRelogio } from '@/app/icones';
import { gerarLink, revogarLink } from './acoes';
import {
  linkDoWhatsApp,
  mensagemParaODono,
  textoDaValidade,
  textoDoVencido,
  type LinkDaTela,
} from './textos';

type Atual = LinkDaTela & { vencido: boolean };

type Estado =
  | { fase: 'inicial'; erro?: 'gerar' | 'revogar' }
  | { fase: 'pronto'; url: string; link: LinkDaTela; erro?: 'revogar' }
  | { fase: 'revogado'; erro?: 'gerar' };

const VALIDADES = [
  { valor: '90_dias', rotulo: '90 dias' },
  { valor: '30_dias', rotulo: '30 dias' },
  { valor: 'ate_arquivar', rotulo: 'Até arquivar a obra', detalhe: 'no máximo 1 ano' },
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
              <p>Link revogado. Ele não abre mais.</p>
            </div>
          )}

          {vencido && (
            <div className="aviso aviso--alerta">
              <IconeAlerta />
              <div>
                <p>
                  <strong>{textoDoVencido(vencido)}</strong>
                </p>
                <p>O dono vê uma página dizendo que o link não abre mais. Gere outro e mande de novo.</p>
              </div>
            </div>
          )}

          {ativo ? (
            <section className="card" aria-labelledby="link-ativo-titulo">
              <p className="card__rotulo" id="link-ativo-titulo">
                Link ativo
              </p>
              <p className="ajuda-com-icone">
                <IconeRelogio />
                {textoDaValidade(ativo)}
              </p>
              <p className="card__legenda">
                Por segurança, o link só aparece na hora em que é gerado. Para mandar de novo, gere um link
                novo: o anterior para de abrir.
              </p>
            </section>
          ) : (
            !vencido && (
              <p>Mande para o dono da obra acompanhar pelo celular, sem baixar nada e sem criar conta.</p>
            )
          )}

          <OQueODonoVe />

          <form action={agir} className="pilha">
            <input type="hidden" name="acao" value="gerar" />
            <input type="hidden" name="obraId" value={obraId} />
            <fieldset className="pilha grupo-escolhas">
              <legend>O link vale por</legend>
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
                <p>Não deu para gerar o link. Tente de novo.</p>
              </div>
            )}

            <button type="submit" className="botao" disabled={ocupado} aria-busy={ocupado || undefined}>
              {ocupado
                ? 'Gerando…'
                : estado.erro === 'gerar'
                  ? 'Tentar de novo'
                  : ativo || vencido || estado.fase === 'revogado'
                    ? 'Gerar link novo'
                    : 'Gerar link'}
            </button>
          </form>
        </>
      )}

      {temLinkParaRevogar && (
        <section className="zona-perigo" aria-labelledby="revogar-titulo">
          <h2 id="revogar-titulo">Revogar link</h2>
          <p>O link para de abrir na hora. Use se mandou para a pessoa errada.</p>
          <button type="button" className="botao botao--perigo" onClick={abrirRevogar}>
            Revogar link
          </button>
        </section>
      )}

      <dialog ref={dialogoRef} className="dialogo" aria-labelledby="dialogo-revogar-titulo">
        <form action={agir} className="pilha">
          <input type="hidden" name="acao" value="revogar" />
          <h2 id="dialogo-revogar-titulo">Revogar o link?</h2>
          <p>Quem tiver o link não vai mais conseguir abrir a página da obra.</p>
          <p>Você pode gerar um link novo depois e mandar de novo.</p>
          {estado.erro === 'revogar' && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>Não deu para revogar. Tente de novo.</p>
            </div>
          )}
          <button
            type="submit"
            className="botao botao--perigo"
            disabled={ocupado}
            aria-busy={ocupado || undefined}
          >
            {ocupado ? 'Revogando…' : 'Revogar link'}
          </button>
          <button
            ref={cancelarRef}
            type="button"
            className="botao botao--secundario"
            disabled={ocupado}
            onClick={() => dialogoRef.current?.close()}
          >
            Cancelar
          </button>
        </form>
      </dialog>
    </div>
  );
}

function OQueODonoVe() {
  return (
    <section className="card o-dono-ve" aria-label="O que o dono vê">
      <div>
        <p className="card__rotulo">O dono vê</p>
        <ul className="lista-marcada">
          <li>
            <IconeOk /> % da obra
          </li>
          <li>
            <IconeOk /> Total gasto até hoje
          </li>
          <li>
            <IconeOk /> Diário com fotos
          </li>
        </ul>
      </div>
      <div>
        <p className="card__rotulo">O dono não vê</p>
        <ul className="lista-marcada lista-marcada--nao">
          <li>
            <IconeFechar /> Cada lançamento, valor e comprovante
          </li>
          <li>
            <IconeFechar /> Endereço da obra e valor previsto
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
        <p>Link pronto. Agora é só mandar.</p>
      </div>

      <div className="campo">
        <span className="campo__rotulo" id="link-da-obra-rotulo">
          Link da obra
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
                <IconeOk /> Copiado
              </>
            ) : (
              'Copiar'
            )}
          </button>
        </div>
        <p className="ajuda-com-icone">
          <IconeRelogio />
          {textoDaValidade(link)}
        </p>
        <p className="so-leitor" aria-live="polite">
          {copiado ? 'Link copiado' : ''}
        </p>
      </div>

      <a className="card__link" href={url} target="_blank" rel="noopener noreferrer">
        Ver como o dono vê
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
          Mandar no WhatsApp
        </a>
      </div>
    </>
  );
}
