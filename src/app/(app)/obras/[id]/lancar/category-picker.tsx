'use client';

import Link from 'next/link';
import { useState } from 'react';
import { IconeOk } from '@/app/icons';
import type { TipoDeLancamento } from '@/domain/entities';
import { CATEGORIAS } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import { IconeDaCategoria } from '../category-icon';
import { useFolhaDoLancar } from './entry-sheet';

export function EscolhaDeCategoria({
  destino,
  tipoInicial,
}: {
  /** Tela que recebe ?tipo=&categoria= (o valor de um novo lançamento, ou a edição). */
  destino: string;
  tipoInicial: TipoDeLancamento;
}) {
  const [tipo, setTipo] = useState<TipoDeLancamento>(tipoInicial);
  // Na folha (issue 117), o próximo passo troca a folha no lugar (o voltar
  // fecha a folha inteira). Na página própria, link comum: a navegação do Next
  // abriria a folha por cima da página.
  const naFolha = useFolhaDoLancar() !== null;

  return (
    <div className="pilha">
      <SeletorDeTipo tipo={tipo} aoTrocar={setTipo} />
      <h2 className="card__rotulo">{tipo === 'despesa' ? T.flow.expenseOf : T.flow.incomeFrom}</h2>
      <ul className="grade-categorias">
        {CATEGORIAS[tipo].map((c) => (
          <li key={c.valor}>
            {naFolha ? (
              <Link className="categoria-botao" href={`${destino}?tipo=${tipo}&categoria=${c.valor}`} replace>
                <IconeDaCategoria categoria={c.valor} />
                {c.rotulo}
              </Link>
            ) : (
              <a className="categoria-botao" href={`${destino}?tipo=${tipo}&categoria=${c.valor}`}>
                <IconeDaCategoria categoria={c.valor} />
                {c.rotulo}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SeletorDeTipo({
  tipo,
  aoTrocar,
}: {
  tipo: TipoDeLancamento;
  aoTrocar: (tipo: TipoDeLancamento) => void;
}) {
  const opcoes: [TipoDeLancamento, string][] = [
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
