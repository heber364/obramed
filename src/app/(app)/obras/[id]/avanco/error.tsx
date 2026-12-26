'use client';

import { ErrorIcon } from '@/app/icons';
import { progress as T } from '@/i18n/pt-BR/progress';

export default function ProgressError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <header className="cabecalho-tela">
        <h1>{T.title}</h1>
      </header>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <ErrorIcon />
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
