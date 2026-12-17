'use client';

import { IconeErro } from '@/app/icones';

export default function ErroNasFotos({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <h1 className="so-leitor">Erro ao abrir as fotos</h1>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">Não deu para carregar as fotos</p>
            <p>Pode ser a internet. As fotos continuam guardadas.</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
