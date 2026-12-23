'use client';

import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { IconeEstrela, IconeFechar } from '@/app/icons';
import { plans as T } from '@/i18n/pt-BR/plans';
import { SeloPro } from './pro-badge';
import { botaoDoConvite, CONVITES, ROTA_DO_PLANO, type MotivoDoConvite } from './helpers';

export interface PropsDoConvite {
  motivo: MotivoDoConvite;
  /** A empresa já usou o teste: o botão diz "Assinar o Pro". */
  testeUsado: boolean;
  /** Só o dono assina. Admin e membro veem o texto de pedir ao responsável. */
  podeAssinar: boolean;
  /** O botão de baixo. Sem ele, fica "Agora não", que só fecha. */
  secundario?: { rotulo: string; href: string };
  onFechar: () => void;
}

/**
 * Convite do Pro: folha que sobe sobre a tela em que a pessoa estava. Só abre
 * quando a pessoa toca em algo (design da #75). É um <dialog> modal: o foco
 * fica preso dentro e Esc fecha.
 */
export function ConviteDoPro({ motivo, testeUsado, podeAssinar, secundario, onFechar }: PropsDoConvite) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const texto = CONVITES[motivo];
  const idTitulo = `convite-${motivo}-titulo`;
  const idTexto = `convite-${motivo}-texto`;

  useEffect(() => {
    const d = dialogo.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={dialogo}
      className="folha convite-do-pro"
      aria-labelledby={idTitulo}
      aria-describedby={idTexto}
      onClose={onFechar}
    >
      <div className="pilha">
        <div className="folha__topo">
          <div className="convite-do-pro__titulo">
            <SeloPro />
            <h2 id={idTitulo} className="folha__titulo">
              {texto.titulo}
            </h2>
          </div>
          <button
            type="button"
            className="botao-icone"
            aria-label={T.close}
            onClick={() => dialogo.current?.close()}
          >
            <IconeFechar />
          </button>
        </div>
        <p id={idTexto}>{texto.texto}</p>
        {podeAssinar ? (
          <>
            <Link className="botao" href={ROTA_DO_PLANO}>
              <IconeEstrela />
              {botaoDoConvite(testeUsado)}
            </Link>
            {secundario ? (
              <Link className="botao botao--secundario" href={secundario.href}>
                {secundario.rotulo}
              </Link>
            ) : (
              <button
                type="button"
                className="botao botao--secundario"
                onClick={() => dialogo.current?.close()}
              >
                {T.notNow}
              </button>
            )}
          </>
        ) : (
          <p className="convite-do-pro__pedir">{texto.semPermissao}</p>
        )}
      </div>
    </dialog>
  );
}
