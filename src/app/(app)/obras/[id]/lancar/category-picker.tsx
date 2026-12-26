'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CheckIcon } from '@/app/icons';
import type { EntryType } from '@/domain/entities';
import { CATEGORIES } from '@/domain/rules/entries';
import { money as T } from '@/i18n/pt-BR/money';
import { CategoryIcon } from '../category-icon';
import { usePostSheet } from './entry-sheet';

export function CategoryChoice({
  destination,
  initialType,
}: {
  /** Screen that receives ?tipo=&categoria= (the amount of a new entry, or the edit). */
  destination: string;
  initialType: EntryType;
}) {
  const [type, setType] = useState<EntryType>(initialType);
  // In the sheet (issue 117), the next step swaps the sheet in place (back
  // closes the whole sheet). On the own page, a plain link: Next's navigation
  // would open the sheet over the page.
  const inSheet = usePostSheet() !== null;

  return (
    <div className="pilha">
      <TypeSelector type={type} onSwitch={setType} />
      <h2 className="card__rotulo">{type === 'despesa' ? T.flow.expenseOf : T.flow.incomeFrom}</h2>
      <ul className="grade-categorias">
        {CATEGORIES[type].map((c) => (
          <li key={c.value}>
            {inSheet ? (
              <Link
                className="categoria-botao"
                href={`${destination}?tipo=${type}&categoria=${c.value}`}
                replace
              >
                <CategoryIcon category={c.value} />
                {c.label}
              </Link>
            ) : (
              <a className="categoria-botao" href={`${destination}?tipo=${type}&categoria=${c.value}`}>
                <CategoryIcon category={c.value} />
                {c.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function TypeSelector({ type, onSwitch }: { type: EntryType; onSwitch: (type: EntryType) => void }) {
  const options: [EntryType, string][] = [
    ['despesa', T.kind.expense.title],
    ['receita', T.kind.income.title],
  ];
  return (
    <div className="seletor-tipo" role="group" aria-label={T.flow.kindAria}>
      {options.map(([amount, label]) => (
        <button
          key={amount}
          type="button"
          className="seletor-tipo__opcao"
          aria-pressed={type === amount}
          onClick={() => onSwitch(amount)}
        >
          {type === amount && <CheckIcon />}
          {label}
        </button>
      ))}
    </div>
  );
}
