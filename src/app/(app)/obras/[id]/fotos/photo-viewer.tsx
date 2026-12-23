'use client';

import { useImperativeHandle, useRef, useState, useTransition, type PointerEvent, type Ref } from 'react';
import { IconeAvancar, IconeErro, IconeFechar, IconeVoltar } from '@/app/icons';
import { apagarFoto } from './actions';
import { descricaoParaApagar, quandoFoiEnviada, type FotoDaTela } from './texts';

export interface ControleDoVisor {
  abrir(indice: number): void;
}

/**
 * Visualizador em tela cheia das fotos (#13): setas, arrastar para os lados,
 * tentar de novo a imagem e apagar com confirmação. A galeria, o formulário
 * do dia e o dia aberto do diário (#72) usam o mesmo.
 */
export function VisorDeFotos({
  ref,
  obraId,
  fotos,
  aoFechar,
  aoApagar,
  podeApagar = true,
}: {
  ref: Ref<ControleDoVisor>;
  obraId: string;
  fotos: FotoDaTela[];
  /** O visor fechou com esta foto aberta: devolva o foco à miniatura dela. */
  aoFechar?: (foto: FotoDaTela | undefined) => void;
  /** A foto foi apagada no servidor e o visor já fechou. */
  aoApagar?: (foto: FotoDaTela) => void;
  /** Obra só para consulta (#75): vê a foto, sem o botão de apagar. */
  podeApagar?: boolean;
}) {
  const visor = useRef<HTMLDialogElement>(null);
  const confirmar = useRef<HTMLDialogElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const fecharVisor = useRef<HTMLButtonElement>(null);
  const toqueInicial = useRef<number | undefined>(undefined);

  const [aberta, setAberta] = useState<number>();
  const [tentativaDaImagem, setTentativaDaImagem] = useState(0);
  const [imagemFalhou, setImagemFalhou] = useState(false);
  const [apagando, iniciarApagar] = useTransition();
  const [falhaAoApagar, setFalhaAoApagar] = useState(false);

  useImperativeHandle(ref, () => ({
    abrir(indice: number) {
      setAberta(indice);
      setTentativaDaImagem(0);
      setImagemFalhou(false);
      visor.current?.showModal();
      fecharVisor.current?.focus();
    },
  }));

  const atual = aberta === undefined ? undefined : fotos[aberta];

  function trocar(passo: 1 | -1) {
    if (aberta === undefined || fotos.length === 0) return;
    setAberta((aberta + passo + fotos.length) % fotos.length);
    setTentativaDaImagem(0);
    setImagemFalhou(false);
  }

  function aoFecharVisor() {
    setAberta(undefined);
    aoFechar?.(atual);
  }

  function aoSoltar(e: PointerEvent) {
    const inicio = toqueInicial.current;
    toqueInicial.current = undefined;
    if (inicio === undefined) return;
    const dx = e.clientX - inicio;
    if (Math.abs(dx) > 50) trocar(dx < 0 ? 1 : -1);
  }

  function confirmarApagar() {
    const foto = atual;
    if (!foto) return;
    setFalhaAoApagar(false);
    iniciarApagar(async () => {
      try {
        const r = await apagarFoto(obraId, foto.id);
        if (!r.ok) return setFalhaAoApagar(true);
        confirmar.current?.close();
        visor.current?.close();
        aoApagar?.(foto);
      } catch {
        setFalhaAoApagar(true);
      }
    });
  }

  return (
    <dialog
      ref={visor}
      className="visor"
      aria-label={atual ? `Foto ${(aberta ?? 0) + 1} de ${fotos.length}` : 'Foto'}
      onClose={aoFecharVisor}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') trocar(1);
        else if (e.key === 'ArrowLeft') trocar(-1);
      }}
    >
      <div className="visor__topo">
        <button
          ref={fecharVisor}
          type="button"
          className="botao-icone"
          aria-label="Fechar"
          onClick={() => visor.current?.close()}
        >
          <IconeFechar />
        </button>
        <p className="visor__contador">
          {(aberta ?? 0) + 1} de {fotos.length}
        </p>
      </div>

      <div
        className="visor__palco"
        onPointerDown={(e) => {
          toqueInicial.current = e.clientX;
        }}
        onPointerUp={aoSoltar}
        onPointerCancel={() => {
          toqueInicial.current = undefined;
        }}
      >
        {fotos.length > 1 && (
          <button
            type="button"
            className="botao-icone visor__seta"
            aria-label="Anterior"
            onClick={() => trocar(-1)}
          >
            <IconeVoltar />
          </button>
        )}
        {atual &&
          (imagemFalhou ? (
            <div className="visor__falhou">
              <p className="aviso__titulo">Não deu para abrir a foto</p>
              <p>Pode ser a internet. Toque para abrir de novo.</p>
              <button
                type="button"
                className="botao botao--secundario"
                onClick={() => {
                  setImagemFalhou(false);
                  setTentativaDaImagem((t) => t + 1);
                }}
              >
                Abrir de novo
              </button>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- rota da app com sessão, sem otimização
            <img
              key={`${atual.id}-${tentativaDaImagem}`}
              className="visor__foto"
              src={`/fotos/${atual.id}${tentativaDaImagem > 0 ? `?de-novo=${tentativaDaImagem}` : ''}`}
              alt={quandoFoiEnviada(atual)}
              onError={() => {
                // Tenta de novo uma vez sozinho antes de mostrar a falha.
                if (tentativaDaImagem === 0) setTentativaDaImagem(1);
                else setImagemFalhou(true);
              }}
            />
          ))}
        {fotos.length > 1 && (
          <button
            type="button"
            className="botao-icone visor__seta"
            aria-label="Próxima"
            onClick={() => trocar(1)}
          >
            <IconeAvancar />
          </button>
        )}
      </div>

      {atual && (
        <div className="visor__rodape">
          <p>{quandoFoiEnviada(atual)}</p>
          {atual.criadoPorNome && <p>Enviada por {atual.criadoPorNome}</p>}
          {podeApagar && (
            <button
              type="button"
              className="botao visor__apagar"
              onClick={() => {
                setFalhaAoApagar(false);
                confirmar.current?.showModal();
                cancelar.current?.focus();
              }}
            >
              Apagar foto
            </button>
          )}
        </div>
      )}

      <dialog ref={confirmar} className="dialogo" aria-labelledby="apagar-foto-titulo">
        <div className="pilha">
          <h2 id="apagar-foto-titulo">Apagar esta foto?</h2>
          {atual && <p>{descricaoParaApagar(atual)}</p>}
          <p>Ela sai da obra, do diário e do link do dono. Não dá para desfazer.</p>
          {falhaAoApagar && (
            <div className="aviso aviso--erro" role="alert">
              <IconeErro />
              <p>Não deu para apagar. Tente de novo.</p>
            </div>
          )}
          <button
            type="button"
            className="botao botao--perigo"
            disabled={apagando}
            aria-busy={apagando || undefined}
            onClick={confirmarApagar}
          >
            {apagando ? 'Apagando…' : 'Apagar foto'}
          </button>
          <button
            ref={cancelar}
            type="button"
            className="botao botao--secundario"
            disabled={apagando}
            onClick={() => confirmar.current?.close()}
          >
            Cancelar
          </button>
        </div>
      </dialog>
    </dialog>
  );
}
