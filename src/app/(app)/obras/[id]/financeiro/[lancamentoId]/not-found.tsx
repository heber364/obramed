'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { IconeAlerta } from '@/app/icons';
import { money } from '@/i18n/pt-BR/money';

const T = money.detail.notFound;

export default function LancamentoNaoEncontrado() {
  const { id } = useParams<{ id: string }>();
  return (
    <main>
      <h1 className="so-leitor">{T.heading}</h1>
      <div className="pilha">
        <div className="aviso aviso--alerta" role="alert">
          <IconeAlerta />
          <div>
            <p className="aviso__titulo">{T.title}</p>
            <p>{T.hint}</p>
          </div>
        </div>
        <Link className="botao botao--secundario" href={`/obras/${id}/financeiro`}>
          {T.seeEntries}
        </Link>
      </div>
    </main>
  );
}
