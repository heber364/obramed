'use client';

import Link from 'next/link';
import { useState } from 'react';
import { IconeOk } from '@/app/icones';
import type { TipoDeLancamento } from '@/dominio/entidades';
import { CATEGORIAS } from '@/dominio/regras/lancamentos';
import { IconeDaCategoria } from '../icone-da-categoria';

export function EscolhaDeCategoria({
  destino,
  tipoInicial,
}: {
  /** Tela que recebe ?tipo=&categoria= (o valor de um novo lançamento, ou a edição). */
  destino: string;
  tipoInicial: TipoDeLancamento;
}) {
  const [tipo, setTipo] = useState<TipoDeLancamento>(tipoInicial);

  return (
    <div className="pilha">
      <SeletorDeTipo tipo={tipo} aoTrocar={setTipo} />
      <h2 className="card__rotulo">{tipo === 'despesa' ? 'Despesa de quê?' : 'Receita de onde?'}</h2>
      <ul className="grade-categorias">
        {CATEGORIAS[tipo].map((c) => (
          <li key={c.valor}>
            <Link className="categoria-botao" href={`${destino}?tipo=${tipo}&categoria=${c.valor}`}>
              <IconeDaCategoria categoria={c.valor} />
              {c.rotulo}
            </Link>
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
    ['despesa', 'Despesa'],
    ['receita', 'Receita'],
  ];
  return (
    <div className="seletor-tipo" role="group" aria-label="Tipo de lançamento">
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
