'use client';

import { IconeErro } from '@/app/icons';
import { money } from '@/i18n/pt-BR/money';

const T = money.list;

export default function ErroNoFinanceiro({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main>
      <header className="cabecalho-tela">
        <h1>{T.title}</h1>
      </header>
      <div className="pilha">
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div>
            <p className="aviso__titulo">{T.loadError.title}</p>
            <p>{T.loadError.hint}</p>
          </div>
        </div>
        <button type="button" className="botao" onClick={reset}>
          {money.retry}
        </button>
      </div>
    </main>
  );
}
