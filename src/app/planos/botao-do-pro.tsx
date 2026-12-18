'use client';

import { useState, type ReactNode } from 'react';
import { ConviteDoPro } from './convite-do-pro';
import { SeloPro } from './selo-pro';
import type { MotivoDoConvite } from './textos';

/**
 * Recurso do Pro mostrado no Grátis: botão tracejado com o selo PRO. Tocar
 * abre o convite do Pro, em vez de esconder o recurso (design da #75).
 */
export function BotaoDoPro({
  motivo,
  rotulo,
  icone,
  testeUsado,
  podeAssinar,
}: {
  motivo: MotivoDoConvite;
  rotulo: string;
  icone?: ReactNode;
  testeUsado: boolean;
  podeAssinar: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <button
        type="button"
        className="botao botao--secundario botao--do-pro"
        aria-haspopup="dialog"
        onClick={() => setAberto(true)}
      >
        {icone}
        {rotulo}
        <SeloPro />
      </button>
      {aberto && (
        <ConviteDoPro
          motivo={motivo}
          testeUsado={testeUsado}
          podeAssinar={podeAssinar}
          onFechar={() => setAberto(false)}
        />
      )}
    </>
  );
}
