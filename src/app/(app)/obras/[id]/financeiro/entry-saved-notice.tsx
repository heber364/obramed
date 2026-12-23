'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { IconeOk } from '@/app/icons';
import { money } from '@/i18n/pt-BR/money';
import { desfazerLancamento } from './actions';

// "Despesa de R$ 1.480,00 lançada." com Desfazer. Some em 10 s ou no próximo
// toque fora dele, e tira o ?lancado= da URL para não voltar ao recarregar.

export function AvisoDeLancado({
  id,
  texto,
  urlSemAviso,
}: {
  id: string;
  texto: string;
  urlSemAviso: string;
}) {
  const router = useRouter();
  const [visivel, setVisivel] = useState(true);
  const avisoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!visivel) return;
    const esconder = () => {
      setVisivel(false);
      router.replace(urlSemAviso, { scroll: false });
    };
    const tempo = window.setTimeout(esconder, 10_000);
    const aoTocar = (e: PointerEvent) => {
      if (!avisoRef.current?.contains(e.target as Node)) esconder();
    };
    document.addEventListener('pointerdown', aoTocar);
    return () => {
      window.clearTimeout(tempo);
      document.removeEventListener('pointerdown', aoTocar);
    };
  }, [visivel, router, urlSemAviso]);

  if (!visivel) return null;
  return (
    <div ref={avisoRef} className="aviso aviso--sucesso" role="status">
      <IconeOk />
      <p className="aviso__texto">{texto}</p>
      <form action={desfazerLancamento}>
        <input type="hidden" name="id" value={id} />
        <button type="submit" className="aviso__acao">
          {money.list.undo}
        </button>
      </form>
    </div>
  );
}
