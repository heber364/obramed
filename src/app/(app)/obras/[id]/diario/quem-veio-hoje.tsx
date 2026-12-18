'use client';

import Link from 'next/link';
import { useState, type RefObject } from 'react';
import { IconeEditar, IconeEquipe, IconeMais, IconeMenos } from '@/app/icones';
import { EQUIPE_MAXIMA } from '@/dominio/regras/diario';
import type { EquipeDoFormulario } from './carregar';
import { equipeDigitada, equipeMaisUm, totalDoDia, totalNaObra } from './textos';

/**
 * "Quem veio hoje" no formulário do dia (#73, D2-dia-form e D2-dia-sem-equipe).
 * A pessoa marca quem veio e soma os "outros sem cadastro". O número da equipe
 * do dia vai junto, em `equipe`, igual a marcados + avulsos.
 */
export function QuemVeioHoje({
  obraId,
  origem,
  equipe,
  erro,
  avulsosRef,
}: {
  obraId: string;
  /** Para o Voltar da equipe trazer de volta a este formulário. */
  origem: string;
  equipe: EquipeDoFormulario;
  erro?: string;
  avulsosRef: RefObject<HTMLInputElement | null>;
}) {
  const [marcados, setMarcados] = useState(() => new Set(equipe.marcados));
  const [avulsos, setAvulsos] = useState(String(equipe.avulsos));
  const [anuncio, setAnuncio] = useState('');

  const naEquipe = new Set(equipe.pessoas.map((p) => p.id));
  const ontem = equipe.ontem.filter((id) => naEquipe.has(id));
  const total = totalDoDia(marcados.size, avulsos);
  const cheio = total >= EQUIPE_MAXIMA;
  const linkDaEquipe = `/obras/${obraId}/equipe?de=${encodeURIComponent(origem)}`;

  function marcar(id: string, veio: boolean) {
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (veio) novo.add(id);
      else novo.delete(id);
      return novo;
    });
  }

  function repetirOntem() {
    setMarcados(new Set(ontem));
    setAnuncio(`Marcada a mesma equipe de ontem: ${ontem.length}.`);
  }

  function mudarAvulsos(passo: 1 | -1) {
    const novo = equipeMaisUm(avulsos, passo);
    setAvulsos(novo);
    setAnuncio(`${novo} sem cadastro`);
  }

  return (
    <section className="quem-veio" aria-labelledby="dia-quem-rotulo">
      <div className="quem-veio__topo">
        <h2 id="dia-quem-rotulo" className="campo__rotulo">
          Quem veio hoje
        </h2>
        <output className="quem-veio__total" aria-live="polite">
          {totalNaObra(total)}
        </output>
      </div>

      {[...marcados].map((id) => (
        <input key={id} type="hidden" name="veio" value={id} />
      ))}
      <input type="hidden" name="quem_veio" value="1" />
      <input type="hidden" name="equipe" value={total} />

      {equipe.pessoas.length === 0 ? (
        <>
          <div className="card quem-veio__convite">
            <p>Cadastre a equipe uma vez e depois é só marcar quem veio, com nome e função.</p>
            <Link
              className="botao botao--secundario"
              href={`/obras/${obraId}/equipe/nova?de=${encodeURIComponent(origem)}`}
            >
              <IconeMais />
              Adicionar pessoa
            </Link>
          </div>
          <p className="campo__ajuda">Ou conte só quantas pessoas vieram:</p>
        </>
      ) : (
        <>
          {ontem.length > 0 && (
            <button type="button" className="botao botao--secundario quem-veio__ontem" onClick={repetirOntem}>
              <IconeEquipe />
              Mesma equipe de ontem · {ontem.length}
            </button>
          )}
          <ul className="quem-veio__lista">
            {equipe.pessoas.map((p) => {
              const veio = marcados.has(p.id);
              return (
                <li key={p.id}>
                  <label className="quem-veio__pessoa">
                    <input
                      type="checkbox"
                      checked={veio}
                      disabled={!veio && cheio}
                      onChange={(e) => marcar(p.id, e.currentTarget.checked)}
                    />
                    <span className="equipe__texto">
                      <strong>{p.nome}</strong>
                      <span>{p.funcao}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="quem-veio__avulsos">
        <label className="campo__rotulo" htmlFor="dia-avulsos">
          Outros sem cadastro
        </label>
        <div className="contador">
          <button
            type="button"
            className="contador__botao"
            aria-label="Um a menos sem cadastro"
            onClick={() => mudarAvulsos(-1)}
            disabled={avulsos === '0' || avulsos === ''}
          >
            <IconeMenos />
          </button>
          <span className="contador__valor">
            <input
              ref={avulsosRef}
              id="dia-avulsos"
              name="avulsos"
              className="contador__numero"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              enterKeyHint="next"
              value={avulsos}
              aria-invalid={erro ? true : undefined}
              aria-describedby={`dia-avulsos-ajuda${erro ? ' dia-erro-equipe' : ''}`}
              onChange={(e) => setAvulsos(equipeDigitada(e.currentTarget.value))}
              onBlur={() => setAvulsos((v) => (v === '' ? '0' : v))}
            />
          </span>
          <button
            type="button"
            className="contador__botao"
            aria-label="Um a mais sem cadastro"
            onClick={() => mudarAvulsos(1)}
            disabled={cheio}
          >
            <IconeMais />
          </button>
        </div>
        <p id="dia-avulsos-ajuda" className="campo__ajuda">
          Diarista ou ajudante que não está na lista. Conta no total.
        </p>
      </div>

      <output className="so-leitor" aria-live="polite">
        {anuncio}
      </output>
      {erro && (
        <p id="dia-erro-equipe" className="campo__erro">
          {erro}
        </p>
      )}

      {equipe.pessoas.length > 0 && (
        <Link className="quem-veio__editar" href={linkDaEquipe}>
          <IconeEditar />
          Cadastrar ou editar a equipe
        </Link>
      )}
    </section>
  );
}
