'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { IconeAlerta } from '@/app/icones';

export default function LancamentoNaoEncontrado() {
  const { id } = useParams<{ id: string }>();
  return (
    <main>
      <h1 className="so-leitor">Lançamento não encontrado</h1>
      <div className="pilha">
        <div className="aviso aviso--alerta" role="alert">
          <IconeAlerta />
          <div>
            <p className="aviso__titulo">Esse lançamento não está mais aqui</p>
            <p>Ele foi excluído ou o endereço está errado.</p>
          </div>
        </div>
        <Link className="botao botao--secundario" href={`/obras/${id}/financeiro`}>
          Ver lançamentos
        </Link>
      </div>
    </main>
  );
}
