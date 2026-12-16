'use client';

import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import {
  IconeAlerta,
  IconeDescer,
  IconeErro,
  IconeLixeira,
  IconeMais,
  IconeOk,
  IconeSubir,
} from '@/app/icones';
import { MAXIMO_DE_ETAPAS, NOME_MAXIMO, situacaoDaSoma } from '@/dominio/regras/etapas';
import { salvarEtapas, type EstadoDasEtapas } from '../acoes';

interface EtapaGuardada {
  id: string;
  nome: string;
  peso: number;
  percentualConcluido: number;
}

interface Linha {
  /** Chave estável para o React e para o foco; não vai para o servidor. */
  chave: string;
  id: string | null;
  nome: string;
  peso: string;
  percentualConcluido: number;
}

let proximaChave = 0;
const novaChave = () => `nova-${(proximaChave += 1)}`;

const pesoDe = (texto: string) => (/^\d{1,3}$/.test(texto.trim()) ? Number(texto.trim()) : 0);
const ordinal = (n: number) => `${n}ª`;
const nomeOuEtapa = (l: Linha, posicao: number) => l.nome.trim() || `Etapa ${posicao + 1}`;

/**
 * Lista editável de etapas: setas para a ordem (sem arrastar, que erra mais
 * no sol e com luva), nome, peso e lixeira. A soma dos pesos fica fixa no
 * rodapé, e o Salvar só libera em 100%. O servidor confere tudo de novo.
 */
export function EditorDeEtapas({ obraId, etapas }: { obraId: string; etapas: readonly EtapaGuardada[] }) {
  const [linhas, setLinhas] = useState<Linha[]>(() =>
    etapas.length > 0
      ? etapas.map((e) => ({
          chave: e.id,
          id: e.id,
          nome: e.nome,
          peso: String(e.peso),
          percentualConcluido: e.percentualConcluido,
        }))
      : [{ chave: novaChave(), id: null, nome: '', peso: '100', percentualConcluido: 0 }],
  );
  const [ultimoPeso, setUltimoPeso] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  const [tirando, setTirando] = useState<Linha | null>(null);
  const focoRef = useRef<string | null>(null);
  const dialogoRef = useRef<HTMLDialogElement>(null);

  const [estado, enviar, salvando] = useActionState(
    async (_anterior: EstadoDasEtapas, form: FormData): Promise<EstadoDasEtapas> => {
      try {
        return await salvarEtapas({}, form);
      } catch (erro) {
        // O redirect depois de salvar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        return { erro: 'Não deu para salvar as etapas. Tente de novo.' };
      }
    },
    {},
  );

  // Depois de mover, adicionar ou tirar, o foco vai para onde a pessoa está.
  useEffect(() => {
    if (focoRef.current) {
      document.getElementById(focoRef.current)?.focus();
      focoRef.current = null;
    }
  }, [linhas]);

  useEffect(() => {
    if (tirando) dialogoRef.current?.showModal();
  }, [tirando]);

  const soma = situacaoDaSoma(linhas.map((l) => ({ peso: pesoDe(l.peso) })));

  function mudar(chave: string, campo: 'nome' | 'peso', valor: string) {
    setLinhas((atual) => atual.map((l) => (l.chave === chave ? { ...l, [campo]: valor } : l)));
    if (campo === 'peso') setUltimoPeso(chave);
  }

  function mover(posicao: number, direcao: -1 | 1) {
    const destino = posicao + direcao;
    const linha = linhas[posicao];
    if (!linha || destino < 0 || destino >= linhas.length) return;
    const nova = [...linhas];
    nova.splice(posicao, 1);
    nova.splice(destino, 0, linha);
    // Na ponta, a seta da mesma direção some do alcance; o foco vai para a outra.
    const naPonta = destino === 0 || destino === linhas.length - 1;
    const seta = naPonta ? (direcao === -1 ? 'descer' : 'subir') : direcao === -1 ? 'subir' : 'descer';
    focoRef.current = `${seta}-${linha.chave}`;
    setLinhas(nova);
    setAnuncio(`${nomeOuEtapa(linha, destino)} agora é a ${ordinal(destino + 1)}.`);
  }

  function adicionar() {
    const chave = novaChave();
    focoRef.current = `nome-${chave}`;
    setLinhas((atual) => [...atual, { chave, id: null, nome: '', peso: '0', percentualConcluido: 0 }]);
    setAnuncio('Etapa nova no fim da lista.');
  }

  function tirarDeVez(linha: Linha) {
    const posicao = linhas.findIndex((l) => l.chave === linha.chave);
    const vizinha = linhas[posicao + 1] ?? linhas[posicao - 1];
    focoRef.current = vizinha ? `nome-${vizinha.chave}` : 'adicionar-etapa';
    setLinhas((atual) => atual.filter((l) => l.chave !== linha.chave));
    setAnuncio(`${nomeOuEtapa(linha, posicao)} saiu da lista.`);
  }

  function pedirParaTirar(linha: Linha) {
    // Etapa ainda em 0% sai direto; começada, só com confirmação.
    if (linha.percentualConcluido > 0) setTirando(linha);
    else tirarDeVez(linha);
  }

  function fecharDialogo() {
    dialogoRef.current?.close();
    setTirando(null);
  }

  const errosDaLinha = (posicao: number) => (estado.erros ?? []).filter((e) => e.linha === posicao);

  return (
    <form action={enviar} className="pilha">
      <input type="hidden" name="obraId" value={obraId} />
      <p>Toque nas setas para mudar a ordem. Uma etapa já começada só sai se você confirmar.</p>

      {estado.erro && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{estado.erro}</p>
        </div>
      )}

      <p className="so-leitor" aria-live="polite">
        {anuncio}
      </p>

      <fieldset className="pilha" disabled={salvando}>
        <legend className="so-leitor">Etapas da obra</legend>
        <ol className="editor-etapas">
          {linhas.map((l, posicao) => {
            const nome = nomeOuEtapa(l, posicao);
            const erros = errosDaLinha(posicao);
            const erroNome = erros.find((e) => e.campo === 'nome');
            const erroPeso = erros.find((e) => e.campo === 'peso');
            const pesoInvalido = Boolean(erroPeso) || (!soma.ok && ultimoPeso === l.chave);
            return (
              <li key={l.chave} className="editor-etapas__linha">
                <input type="hidden" name="id" value={l.id ?? ''} />
                <div className="editor-etapas__setas">
                  <button
                    type="button"
                    id={`subir-${l.chave}`}
                    className="editor-etapas__seta"
                    aria-label={`Subir ${nome}`}
                    disabled={posicao === 0}
                    onClick={() => mover(posicao, -1)}
                  >
                    <IconeSubir />
                  </button>
                  <button
                    type="button"
                    id={`descer-${l.chave}`}
                    className="editor-etapas__seta"
                    aria-label={`Descer ${nome}`}
                    disabled={posicao === linhas.length - 1}
                    onClick={() => mover(posicao, 1)}
                  >
                    <IconeDescer />
                  </button>
                </div>

                <div className="editor-etapas__nome">
                  <label className="so-leitor" htmlFor={`nome-${l.chave}`}>
                    Nome da {ordinal(posicao + 1)} etapa
                  </label>
                  <input
                    id={`nome-${l.chave}`}
                    className="campo__entrada"
                    name="nome"
                    value={l.nome}
                    maxLength={NOME_MAXIMO}
                    required
                    autoComplete="off"
                    placeholder="Nome da etapa"
                    aria-invalid={erroNome ? true : undefined}
                    aria-describedby={erroNome ? `erro-nome-${l.chave}` : undefined}
                    onChange={(ev) => mudar(l.chave, 'nome', ev.target.value)}
                  />
                  {erroNome && (
                    <p id={`erro-nome-${l.chave}`} className="campo__erro">
                      {erroNome.mensagem}
                    </p>
                  )}
                </div>

                <div className="editor-etapas__peso">
                  <label className="so-leitor" htmlFor={`peso-${l.chave}`}>
                    Peso de {nome}, em %
                  </label>
                  <input
                    id={`peso-${l.chave}`}
                    className="campo__entrada"
                    name="peso"
                    value={l.peso}
                    inputMode="numeric"
                    pattern="[0-9]{1,3}"
                    maxLength={3}
                    required
                    autoComplete="off"
                    aria-invalid={pesoInvalido || undefined}
                    aria-describedby={erroPeso ? `erro-peso-${l.chave}` : 'soma-pesos'}
                    onChange={(ev) => mudar(l.chave, 'peso', ev.target.value.replace(/\D/g, ''))}
                  />
                  <span aria-hidden="true">%</span>
                  {erroPeso && (
                    <p id={`erro-peso-${l.chave}`} className="campo__erro">
                      {erroPeso.mensagem}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  className="botao-icone"
                  aria-label={`Tirar ${nome}`}
                  onClick={() => pedirParaTirar(l)}
                >
                  <IconeLixeira />
                </button>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          id="adicionar-etapa"
          className="botao botao--secundario"
          disabled={linhas.length >= MAXIMO_DE_ETAPAS}
          onClick={adicionar}
        >
          <IconeMais />
          Adicionar etapa
        </button>
      </fieldset>

      <div className="barra-acoes barra-acoes--soma">
        <div
          id="soma-pesos"
          className={`soma-pesos ${soma.ok ? 'soma-pesos--ok' : 'soma-pesos--erro'}`}
          role="status"
        >
          <span className="soma-pesos__rotulo">Soma dos pesos</span>
          <span className="soma-pesos__total">
            {soma.ok && <IconeOk />}
            {soma.soma}%
          </span>
          {soma.aviso && (
            <span className="soma-pesos__aviso">
              <IconeAlerta />
              {soma.aviso}
            </span>
          )}
        </div>
        <button
          type="submit"
          className="botao"
          disabled={salvando || !soma.ok || linhas.length === 0}
          aria-busy={salvando || undefined}
        >
          {salvando ? 'Salvando…' : 'Salvar etapas'}
        </button>
      </div>

      <dialog
        ref={dialogoRef}
        className="dialogo"
        aria-labelledby="dialogo-tirar-titulo"
        onClose={() => setTirando(null)}
      >
        {tirando && (
          <div className="pilha">
            <h2 id="dialogo-tirar-titulo">Tirar {nomeOuEtapa(tirando, 0)}?</h2>
            <p>
              Ela está em {tirando.percentualConcluido}% e conta {pesoDe(tirando.peso)}% da obra. O histórico
              fica guardado.
            </p>
            <button
              type="button"
              className="botao botao--perigo"
              onClick={() => {
                const linha = tirando;
                fecharDialogo();
                tirarDeVez(linha);
              }}
            >
              Tirar etapa
            </button>
            <button type="button" className="botao botao--secundario" autoFocus onClick={fecharDialogo}>
              Cancelar
            </button>
          </div>
        )}
      </dialog>
    </form>
  );
}
