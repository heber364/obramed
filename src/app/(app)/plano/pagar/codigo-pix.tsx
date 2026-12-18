'use client';

import { useEffect, useRef, useState } from 'react';
import { PIX } from '@/dominio/regras/avisos-do-plano';
import { IconeOk } from '@/app/icones';

/** O código Pix copia e cola com o botão de copiar. */
export function CodigoPix({ codigo }: { codigo: string }) {
  const [copiado, setCopiado] = useState(false);
  const saidaRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 3000);
    return () => clearTimeout(t);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
    } catch {
      // Sem permissão de área de transferência: seleciona para copiar na mão.
      const saida = saidaRef.current;
      if (saida) window.getSelection()?.selectAllChildren(saida);
    }
  }

  return (
    <div className="pilha">
      <p ref={saidaRef} className="pix__codigo">
        {codigo}
      </p>
      <button className="botao" type="button" onClick={copiar}>
        {copiado ? <IconeOk /> : null}
        {copiado ? PIX.copiado : PIX.copiar}
      </button>
      <p className="visualmente-escondido" role="status">
        {copiado ? PIX.copiado : ''}
      </p>
    </div>
  );
}
