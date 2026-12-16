'use client';

import { IconeErro } from '@/app/icones';

export default function ErroNoDiario({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <h1 className="so-leitor">Erro ao abrir o diário</h1>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">Não deu para carregar o diário</p>
            <p>Pode ser a internet. Os registros continuam guardados.</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
