'use client';

import { IconeErro } from '@/app/icones';

export default function ErroNaObra({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <h1 className="so-leitor">Erro ao abrir a obra</h1>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">Não deu para abrir a obra</p>
            <p>Pode ser a internet do canteiro. Nada do que você lançou se perdeu.</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
