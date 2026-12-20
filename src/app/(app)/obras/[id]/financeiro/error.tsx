'use client';

import { IconeErro } from '@/app/icones';

export default function ErroNoFinanceiro({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main>
      <header className="cabecalho-tela">
        <h1>Financeiro</h1>
      </header>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">Não deu para carregar os lançamentos</p>
            <p>Pode ser a internet. Nada se perdeu.</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          Tentar de novo
        </button>
      </div>
    </main>
  );
}
