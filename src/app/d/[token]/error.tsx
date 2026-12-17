'use client';

import { IconeErro } from '@/app/icones';

export default function ErroDaPaginaDoDono({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="pagina-publica__conteudo pilha">
      <h1 className="so-leitor">Erro ao abrir a obra</h1>
      <div className="aviso aviso--erro" role="alert">
        <IconeErro />
        <div>
          <p className="aviso__titulo">Não deu para abrir a obra agora</p>
          <p>Pode ser a internet. O link continua valendo.</p>
        </div>
      </div>
      <button type="button" className="botao" onClick={reset}>
        Tentar de novo
      </button>
    </main>
  );
}
