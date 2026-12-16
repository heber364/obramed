import Link from 'next/link';
import { IconeAlerta } from '@/app/icones';

export default function ObraNaoEncontrada() {
  return (
    <main>
      <h1 className="so-leitor">Obra não encontrada</h1>
      <div className="pilha">
        <div className="aviso aviso--alerta" role="alert">
          <IconeAlerta />
          <div>
            <p className="aviso__titulo">Essa obra não está mais aqui</p>
            <p>Ela foi arquivada ou o endereço está errado.</p>
          </div>
        </div>
        <Link className="botao botao--secundario" href="/obras">
          Ver minhas obras
        </Link>
      </div>
    </main>
  );
}
