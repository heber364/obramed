'use client';

import { IconeErro } from '@/app/icons';
import { projects } from '@/i18n/pt-BR/projects';

const T = projects.error;

export default function ProjectError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <h1 className="so-leitor">{T.heading}</h1>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">{T.title}</p>
            <p>{T.body}</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          {T.retry}
        </button>
      </div>
    </main>
  );
}
