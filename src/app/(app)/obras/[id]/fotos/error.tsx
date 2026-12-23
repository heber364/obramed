'use client';

import { IconeErro } from '@/app/icons';
import { photos as T } from '@/i18n/pt-BR/photos';

export default function ErroNasFotos({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <h1 className="so-leitor">{T.loadError.pageTitle}</h1>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">{T.loadError.title}</p>
            <p>{T.loadError.hint}</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          {T.loadError.retry}
        </button>
      </div>
    </main>
  );
}
