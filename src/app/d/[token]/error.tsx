'use client';

import { IconeErro } from '@/app/icons';
import { ownerPage } from '@/i18n/pt-BR/owner-link';

const T = ownerPage.loadError;

export default function ErroDaPaginaDoDono({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="pagina-publica__conteudo pilha">
      <h1 className="so-leitor">{T.heading}</h1>
      <div className="aviso aviso--erro" role="alert">
        <IconeErro />
        <div>
          <p className="aviso__titulo">{T.title}</p>
          <p>{T.hint}</p>
        </div>
      </div>
      <button type="button" className="botao" onClick={reset}>
        {T.retry}
      </button>
    </main>
  );
}
