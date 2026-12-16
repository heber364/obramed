'use client';

import { IconeErro } from '@/app/icones';

export default function ErroNoAvanco({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <header className="cabecalho-tela">
        <h1>Avanço</h1>
      </header>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">Não deu para carregar o avanço</p>
            <p>Pode ser a internet. As etapas continuam guardadas.</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
