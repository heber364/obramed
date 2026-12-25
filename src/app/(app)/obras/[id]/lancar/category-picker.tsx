'use client';

import Link from 'next/link';
import { useState } from 'react';
import { IconeOk } from '@/app/icons';
import type { EntryType } from '@/domain/entities';
import { CATEGORIES } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import { IconeDaCategoria } from '../category-icon';
import { useFolhaDoLancar } from './entry-sheet';

export function EscolhaDeCategoria({
  destino,
  tipoInicial,
}: {
  /** Tela que recebe ?tipo=&categoria= (o valor de um novo lançamento, ou a edição). */
  destino: string;
  tipoInicial: EntryType;
}) {
  const [tipo, setTipo] = useState<EntryType>(tipoInicial);
  // Na folha (issue 117), o próximo passo troca a folha no lugar (o voltar
  // fecha a folha inteira). Na página própria, link comum: a navegação do Next
  // abriria a folha por cima da página.
  const naFolha = useFolhaDoLancar() !== null;

  return (
    <div className="pilha">
      <SeletorDeTipo tipo={tipo} aoTrocar={setTipo} />
      <h2 className="card__rotulo">{tipo === 'despesa' ? T.flow.expenseOf : T.flow.incomeFrom}</h2>
      <ul className="grade-categorias">
        {CATEGORIES[tipo].map((c) => (
          <li key={c.value}>
            {naFolha ? (
              <Link className="categoria-botao" href={`${destino}?tipo=${tipo}&categoria=${c.value}`} replace>
                <IconeDaCategoria categoria={c.value} />
                {c.label}
              </Link>
            ) : (
              <a className="categoria-botao" href={`${destino}?tipo=${tipo}&categoria=${c.value}`}>
                <IconeDaCategoria categoria={c.value} />
                {c.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SeletorDeTipo({ tipo, aoTrocar }: { tipo: EntryType; aoTrocar: (tipo: EntryType) => void }) {
  const opcoes: [EntryType, string][] = [
    ['despesa', T.kind.expense.title],
    ['receita', T.kind.income.title],
  ];
  return (
    <div className="seletor-tipo" role="group" aria-label={T.flow.kindAria}>
      {opcoes.map(([valor, rotulo]) => (
        <button
          key={valor}
          type="button"
          className="seletor-tipo__opcao"
          aria-pressed={tipo === valor}
          onClick={() => aoTrocar(valor)}
        >
          {tipo === valor && <IconeOk />}
          {rotulo}
        </button>
      ))}
    </div>
  );
}
