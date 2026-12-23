'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { IconeFechar } from '@/app/icons';
import { money } from '@/i18n/pt-BR/money';
import { aoPedirFechar, aoVoltar, deveGuardar, entradasParaSair } from './sheet-history';
import { CONTINUAR_LANCANDO, DESCARTAR, TITULO_DO_DESCARTE } from './sheet-format';

// Folha do Lançar (issue 117, página 16 do canvas): o mesmo fluxo de categoria
// e valor, numa folha que sobe de baixo na própria tela. É uma rota
// interceptada (@folha/(.)lancar): abrir a folha empurra uma entrada no
// histórico, então o voltar do Android e o gesto de voltar fecham a folha e
// deixam a tela como estava. Aberta direto (link salvo, recarregar), a mesma
// rota mostra a página própria.
//
// Fecha pelo ✕, com Esc, tocando no fundo, arrastando para baixo ou pelo
// voltar. Se a pessoa mudou algo, pergunta antes de descartar: para o voltar
// também perguntar, a folha guarda uma entrada a mais no histórico enquanto
// houver mudança.

interface Mudanca {
  suja: boolean;
  aviso: string;
}

interface Folha {
  /** O formulário diz se a pessoa mudou algo e o texto do aviso de descarte. */
  informarMudanca: (mudanca: Mudanca) => void;
  /** Antes de salvar: tira a entrada guardada do histórico, para salvar trocar a folha pela tela salva. */
  antesDeSalvar: () => Promise<void>;
  /** Depois de uma tentativa que não saiu da folha (erro de validação, falha). */
  depoisDeSalvar: () => void;
  /** Ir para outro passo da folha (o "trocar" da categoria) sem deixar entrada a mais no histórico. */
  trocarPasso: (destino: string) => void;
}

const ContextoDaFolha = createContext<Folha | null>(null);

/** Dentro da folha do Lançar, o que ela oferece; na página própria, null. */
export function useFolhaDoLancar(): Folha | null {
  return useContext(ContextoDaFolha);
}

/** Quanto arrastar para baixo (px) para a folha fechar. */
const ARRASTE_PARA_FECHAR = 96;

export function FolhaDoLancar({
  titulo,
  sub,
  alta = false,
  children,
}: {
  titulo: string;
  sub: string;
  /** Passo do valor: a folha sobe quase até o topo, para o teclado de 56 px caber. */
  alta?: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const folha = useRef<HTMLDialogElement>(null);
  const descarte = useRef<HTMLDialogElement>(null);
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const [mudanca, setMudanca] = useState<Mudanca>({ suja: false, aviso: '' });
  const [perguntando, setPerguntando] = useState(false);
  const [arraste, setArraste] = useState(0);
  const [tentativas, setTentativas] = useState(0);
  const inicioDoArraste = useRef<number | null>(null);
  // Estado do histórico, fora do React para não perder entre renders.
  const guardada = useRef(false);
  const saindo = useRef(false);
  const salvando = useRef(false);

  const sair = useCallback(() => {
    if (saindo.current) return;
    saindo.current = true;
    const entradas = entradasParaSair({ guardada: guardada.current });
    guardada.current = false;
    if (entradas === 2) window.history.go(-2);
    else router.back();
  }, [router]);

  const pedirFechar = useCallback(() => {
    if (aoPedirFechar(mudanca.suja) === 'perguntar') setPerguntando(true);
    else sair();
  }, [mudanca.suja, sair]);

  // Abre como modal antes de pintar (trocar de passo não pisca a tela de
  // baixo): o foco fica preso na folha e vai para o título. Ao sair, volta para
  // o botão que abriu (o Lançar da barra, o Editar do detalhe); de um passo
  // para o outro, o foco passa por ele e a folha nova o guarda de novo.
  useLayoutEffect(() => {
    const quemAbriu = document.activeElement as HTMLElement | null;
    const dialogo = folha.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
    tituloRef.current?.focus();
    return () => {
      if (quemAbriu?.isConnected) quemAbriu.focus();
    };
  }, []);

  // Com mudança, guarda uma entrada a mais: o voltar tira essa entrada (a tela
  // não muda) e a folha pergunta, em vez de fechar.
  useEffect(() => {
    const estado = { guardada: guardada.current, saindo: saindo.current, salvando: salvando.current };
    if (deveGuardar({ ...estado, suja: mudanca.suja, perguntando })) {
      window.history.pushState(window.history.state, '', window.location.href);
      guardada.current = true;
    }
  }, [mudanca.suja, perguntando, tentativas]);

  useEffect(() => {
    function voltou() {
      const estado = { guardada: guardada.current, saindo: saindo.current, salvando: salvando.current };
      if (aoVoltar(estado) === 'ignorar') return;
      guardada.current = false;
      setPerguntando(true);
    }
    window.addEventListener('popstate', voltou);
    return () => window.removeEventListener('popstate', voltou);
  }, []);

  useEffect(() => {
    const d = descarte.current;
    if (!d) return;
    if (perguntando && !d.open) d.showModal();
    if (!perguntando && d.open) d.close();
  }, [perguntando]);

  const tirarEntradaGuardada = useCallback(async () => {
    if (!guardada.current) return;
    guardada.current = false;
    await new Promise<void>((pronto) => {
      window.addEventListener('popstate', () => pronto(), { once: true });
      window.history.back();
    });
  }, []);

  const contexto: Folha = {
    informarMudanca: useCallback(
      (nova: Mudanca) =>
        setMudanca((atual) => (atual.suja === nova.suja && atual.aviso === nova.aviso ? atual : nova)),
      [],
    ),
    antesDeSalvar: useCallback(async () => {
      salvando.current = true;
      await tirarEntradaGuardada();
    }, [tirarEntradaGuardada]),
    depoisDeSalvar: useCallback(() => {
      salvando.current = false;
      // Continua na folha com mudança: guarda a entrada de novo.
      setTentativas((n) => n + 1);
    }, []),
    trocarPasso: useCallback(
      (destino: string) => {
        saindo.current = true;
        void tirarEntradaGuardada().then(() => router.replace(destino, { scroll: false }));
      },
      [router, tirarEntradaGuardada],
    ),
  };

  function soltar() {
    const distancia = arraste;
    inicioDoArraste.current = null;
    setArraste(0);
    if (distancia > ARRASTE_PARA_FECHAR) pedirFechar();
  }

  return (
    <ContextoDaFolha.Provider value={contexto}>
      <dialog
        ref={folha}
        className={`folha folha--lancar${alta ? ' folha--alta' : ''}`}
        aria-labelledby="folha-do-lancar-titulo"
        style={arraste ? { transform: `translateY(${arraste}px)` } : undefined}
        onCancel={(e) => {
          // Esc, ou o voltar do Android fechando o diálogo: pergunta antes.
          e.preventDefault();
          pedirFechar();
        }}
        onClose={() => {
          // O navegador fechou sem deixar perguntar: abre de novo e pergunta.
          const dialogo = folha.current;
          if (saindo.current || salvando.current || !dialogo?.isConnected) return;
          dialogo.showModal();
          pedirFechar();
        }}
        onClick={(e) => {
          // Toque no fundo escurecido (fora da folha) fecha.
          if (e.target !== folha.current) return;
          const r = folha.current.getBoundingClientRect();
          const dentro =
            e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
          if (!dentro) pedirFechar();
        }}
      >
        <div
          className="folha__pegador"
          aria-hidden="true"
          onPointerDown={(e: PointerEvent<HTMLDivElement>) => {
            inicioDoArraste.current = e.clientY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e: PointerEvent<HTMLDivElement>) => {
            if (inicioDoArraste.current === null) return;
            setArraste(Math.max(0, e.clientY - inicioDoArraste.current));
          }}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        >
          <span />
        </div>
        <div className="folha__topo">
          <div>
            <h2 id="folha-do-lancar-titulo" className="folha__titulo" ref={tituloRef} tabIndex={-1}>
              {titulo}
            </h2>
            <p className="folha__sub">{sub}</p>
          </div>
          <button type="button" className="botao-icone" aria-label={money.close} onClick={pedirFechar}>
            <IconeFechar />
          </button>
        </div>
        {children}

        <dialog
          ref={descarte}
          className="aviso-de-descarte"
          role="alertdialog"
          aria-labelledby="descarte-titulo"
          aria-describedby="descarte-texto"
          onCancel={(e) => {
            e.preventDefault();
            setPerguntando(false);
          }}
        >
          <h2 id="descarte-titulo" className="aviso-de-descarte__titulo">
            {TITULO_DO_DESCARTE}
          </h2>
          <p id="descarte-texto">{mudanca.aviso}</p>
          <button type="button" className="botao" autoFocus onClick={() => setPerguntando(false)}>
            {CONTINUAR_LANCANDO}
          </button>
          <button
            type="button"
            className="botao botao--perigo"
            onClick={() => {
              setPerguntando(false);
              sair();
            }}
          >
            {DESCARTAR}
          </button>
        </dialog>
      </dialog>
    </ContextoDaFolha.Provider>
  );
}
