'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconeErro, IconeFechar, IconeOk } from '@/app/icons';
import { FUNCAO_OUTRA, funcaoNaTela } from '@/app/(app)/equipe/validation';
import { FUNCAO_MAXIMO, FUNCOES_SUGERIDAS, NOME_MAXIMO } from '@/domain/rules/crew';
import { team as T } from '@/i18n/pt-BR/team';
import { salvarPessoa, type EstadoDaPessoa } from './actions';
import { naEquipe, type Origem } from './crew-helpers';
import { TirarDaEquipe } from './remove-from-crew';

interface Estado extends EstadoDaPessoa {
  falha?: boolean;
  tentativa: number;
}

const OPCOES = [...FUNCOES_SUGERIDAS, FUNCAO_OUTRA] as const;

function rotuloDaOpcao(opcao: string): string {
  return opcao === FUNCAO_OUTRA ? T.form.other : opcao;
}

/**
 * "Nova pessoa" e "Editar" da equipe (#73, D2-pessoa e D2-pessoa-erro). Os
 * campos guardam o que foi digitado se o envio falhar.
 */
export function FormularioDaPessoa({
  obraId,
  obraNome,
  de,
  pessoa,
  aviso,
}: {
  obraId: string;
  obraNome: string;
  de: Origem;
  pessoa?: { id: string; nome: string; funcao: string };
  aviso?: string;
}) {
  const inicial = pessoa ? funcaoNaTela(pessoa.funcao) : { funcao: '', funcaoOutra: '' };
  const [nome, setNome] = useState(pessoa?.nome ?? '');
  const [funcao, setFuncao] = useState(inicial.funcao);
  const [funcaoOutra, setFuncaoOutra] = useState(inicial.funcaoOutra);
  const nomeRef = useRef<HTMLInputElement>(null);
  const funcaoRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const outraRef = useRef<HTMLInputElement>(null);

  const [estado, enviar, enviando] = useActionState(
    async (anterior: Estado, form: FormData): Promise<Estado> => {
      const tentativa = anterior.tentativa + 1;
      try {
        return { ...(await salvarPessoa({}, form)), tentativa };
      } catch (erro) {
        unstable_rethrow(erro);
        return { falha: true, tentativa };
      }
    },
    { tentativa: 0 },
  );

  useEffect(() => {
    const erros = estado.erros;
    if (!erros) return;
    if (erros.nome) nomeRef.current?.focus();
    else if (erros.funcao) funcaoRefs.current[0]?.focus();
    else if (erros.funcaoOutra) outraRef.current?.focus();
  }, [estado]);

  function teclaNaFuncao(evento: KeyboardEvent<HTMLDivElement>) {
    const passo = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[evento.key];
    if (!passo) return;
    evento.preventDefault();
    const atual = OPCOES.findIndex((o) => o === funcao);
    const proximo = (atual + passo + OPCOES.length) % OPCOES.length;
    setFuncao(OPCOES[proximo]!);
    funcaoRefs.current[proximo]?.focus();
  }

  const erros = estado.erros ?? {};
  const erroGeral = estado.falha ? T.errors.failed : estado.erro;
  const lista = naEquipe(obraId, '', de);
  const escolhida = OPCOES.findIndex((o) => o === funcao);

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <div className="cabecalho-tela__texto">
          <h1>{pessoa ? T.form.editTitle : T.form.newTitle}</h1>
          <p className="cabecalho-tela__sub">{obraNome}</p>
        </div>
        <Link className="botao-icone" href={lista} aria-label={T.form.closeWithoutSaving}>
          <IconeFechar />
        </Link>
      </header>

      <form action={enviar} noValidate aria-busy={enviando || undefined} className="pilha">
        {aviso && !erroGeral && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>{aviso}</p>
          </div>
        )}
        {erroGeral && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{erroGeral}</p>
          </div>
        )}

        <input type="hidden" name="obraId" value={obraId} />
        {pessoa && <input type="hidden" name="pessoaId" value={pessoa.id} />}
        {de && <input type="hidden" name="de" value={de} />}
        <input type="hidden" name="funcao" value={funcao} />

        <fieldset className="pilha" disabled={enviando}>
          <legend className="so-leitor">{T.form.legend}</legend>

          <div className="campo">
            <label className="campo__rotulo" htmlFor="pessoa-nome">
              {T.form.name}
            </label>
            <input
              ref={nomeRef}
              id="pessoa-nome"
              name="nome"
              className="campo__entrada"
              autoComplete="off"
              autoCapitalize="words"
              enterKeyHint="next"
              maxLength={NOME_MAXIMO}
              placeholder={T.form.namePlaceholder}
              value={nome}
              aria-required="true"
              aria-invalid={erros.nome ? true : undefined}
              aria-describedby={`pessoa-nome-ajuda${erros.nome ? ' pessoa-erro-nome' : ''}`}
              onChange={(e) => setNome(e.currentTarget.value)}
            />
            {erros.nome && (
              <p id="pessoa-erro-nome" className="campo__erro">
                {erros.nome}
              </p>
            )}
            <p id="pessoa-nome-ajuda" className="campo__ajuda">
              {T.form.nameHint}
            </p>
          </div>

          <div className="campo">
            <p className="campo__rotulo" id="pessoa-funcao-rotulo">
              {T.form.role}
            </p>
            <div
              className="funcoes"
              role="radiogroup"
              aria-labelledby="pessoa-funcao-rotulo"
              aria-required="true"
              aria-invalid={erros.funcao ? true : undefined}
              aria-describedby={erros.funcao ? 'pessoa-erro-funcao' : undefined}
              onKeyDown={teclaNaFuncao}
            >
              {OPCOES.map((opcao, i) => (
                <button
                  key={opcao}
                  ref={(el) => {
                    funcaoRefs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  className="funcoes__opcao"
                  aria-checked={opcao === funcao}
                  tabIndex={opcao === funcao || (escolhida < 0 && i === 0) ? 0 : -1}
                  onClick={() => setFuncao(opcao)}
                >
                  {rotuloDaOpcao(opcao)}
                </button>
              ))}
            </div>
            {erros.funcao && (
              <p id="pessoa-erro-funcao" className="campo__erro">
                {erros.funcao}
              </p>
            )}
          </div>

          {funcao === FUNCAO_OUTRA && (
            <div className="campo">
              <label className="campo__rotulo" htmlFor="pessoa-funcao-outra">
                {T.form.whichRole}
              </label>
              <input
                ref={outraRef}
                id="pessoa-funcao-outra"
                name="funcao_outra"
                className="campo__entrada"
                autoComplete="off"
                maxLength={FUNCAO_MAXIMO}
                placeholder={T.form.rolePlaceholder}
                value={funcaoOutra}
                aria-required="true"
                aria-invalid={erros.funcaoOutra ? true : undefined}
                aria-describedby={erros.funcaoOutra ? 'pessoa-erro-funcao-outra' : undefined}
                onChange={(e) => setFuncaoOutra(e.currentTarget.value)}
              />
              {erros.funcaoOutra && (
                <p id="pessoa-erro-funcao-outra" className="campo__erro">
                  {erros.funcaoOutra}
                </p>
              )}
            </div>
          )}
        </fieldset>

        <div className={`barra-acoes barra-acoes--empilhada${pessoa ? ' barra-acoes--antes-do-fim' : ''}`}>
          <button
            type="submit"
            name="depois"
            value="lista"
            className="botao"
            disabled={enviando}
            aria-busy={enviando || undefined}
          >
            {enviando ? T.form.saving : estado.falha ? T.form.retry : T.form.save}
          </button>
          {!pessoa && (
            <button
              type="submit"
              name="depois"
              value="outra"
              className="botao botao--secundario"
              disabled={enviando}
            >
              {T.form.saveAndAddAnother}
            </button>
          )}
        </div>
      </form>

      {pessoa && <TirarDaEquipe obraId={obraId} pessoaId={pessoa.id} nome={pessoa.nome} de={de} />}
    </main>
  );
}
