'use client';

import Link from 'next/link';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeAlerta, IconeErro, IconeOk, IconeVoltar } from '@/app/icones';
import { formatarReais, reaisParaCentavos } from '@/lib/dinheiro';
import { alterarObra, criarObra, type EstadoDaObra } from './acoes';
import type { CampoDaObra } from './validacao';
import { SairDaConta } from '../sair-da-conta';
import { ConviteDoPro } from '@/app/planos/convite-do-pro';
import { CONVITES } from '@/app/planos/textos';

type Valores = Record<CampoDaObra, string>;

interface Estado extends EstadoDaObra {
  /** Não chegou ao servidor ou o servidor falhou: os campos guardam o que foi digitado. */
  falha?: boolean;
  valores?: Valores;
  /** Muda a cada envio, para o formulário voltar com os valores digitados. */
  tentativa: number;
}

function valoresDoFormulario(form: FormData): Valores {
  const texto = (nome: string) => String(form.get(nome) ?? '');
  return {
    nome: texto('nome'),
    inicio: texto('inicio'),
    endereco: texto('endereco'),
    valorPrevisto: texto('valorPrevisto'),
  };
}

/** Para o convite do Pro, quando o plano não deixa criar mais uma obra. */
export interface PlanoDoFormulario {
  testeUsado: boolean;
  podeAssinar: boolean;
}

export type PropsDoFormulario =
  | { modo: 'criar'; valoresIniciais: Valores; avisoArquivada?: boolean; plano: PlanoDoFormulario }
  | { modo: 'editar'; valoresIniciais: Valores; obraId: string };

const TEXTOS = {
  criar: {
    titulo: 'Nova obra',
    sub: 'Leva menos de um minuto.',
    botao: 'Criar obra',
    enviando: 'Criando obra…',
    falha: 'Não deu para criar a obra',
  },
  editar: {
    titulo: 'Editar obra',
    sub: null,
    botao: 'Salvar alterações',
    enviando: 'Salvando…',
    falha: 'Não deu para salvar as alterações',
  },
} as const;

export function FormularioDeObra(props: PropsDoFormulario) {
  const textos = TEXTOS[props.modo];
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const descartarRef = useRef<HTMLDialogElement>(null);
  const continuarRef = useRef<HTMLButtonElement>(null);
  const [alterado, setAlterado] = useState(false);

  const [estado, enviar, enviando] = useActionState(
    async (anterior: Estado, form: FormData): Promise<Estado> => {
      const valores = valoresDoFormulario(form);
      const tentativa = anterior.tentativa + 1;
      try {
        const resposta = props.modo === 'criar' ? await criarObra({}, form) : await alterarObra({}, form);
        return { ...resposta, valores, tentativa };
      } catch (erro) {
        // O redirect depois de salvar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        return { falha: true, valores, tentativa };
      }
    },
    { tentativa: 0 },
  );

  const valores = estado.valores ?? props.valoresIniciais;
  const erros = estado.erros ?? {};
  const limite = estado.limite;
  // O convite abre a cada envio recusado pelo limite; fechar vale só para esse envio.
  const [conviteFechadoNa, setConviteFechadoNa] = useState(0);
  const conviteAberto = props.modo === 'criar' && !!limite && conviteFechadoNa !== estado.tentativa;

  // Foco no primeiro campo com erro, ou no aviso de falha.
  useEffect(() => {
    if (estado.tentativa === 0) return;
    const alvo = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    alvo?.focus();
  }, [estado]);

  function formatarValorAoSair(evento: React.FocusEvent<HTMLInputElement>) {
    const centavos = reaisParaCentavos(evento.currentTarget.value);
    if (centavos !== undefined && centavos > 0) evento.currentTarget.value = formatarReais(centavos);
  }

  function voltar() {
    if (props.modo !== 'editar') return;
    if (alterado) {
      descartarRef.current?.showModal();
      // O foco começa na opção que não perde nada.
      continuarRef.current?.focus();
    } else router.push(`/obras/${props.obraId}/dados`);
  }

  const COM_AJUDA: CampoDaObra[] = ['nome', 'inicio', 'valorPrevisto'];
  const campo = (nome: CampoDaObra) => ({
    id: `obra-${nome}`,
    name: nome,
    defaultValue: valores[nome],
    'aria-invalid': erros[nome] ? true : undefined,
    'aria-describedby':
      [erros[nome] ? `obra-${nome}-erro` : null, COM_AJUDA.includes(nome) ? `obra-${nome}-ajuda` : null]
        .filter(Boolean)
        .join(' ') || undefined,
  });

  const erroDoCampo = (nome: CampoDaObra) =>
    erros[nome] ? (
      <span id={`obra-${nome}-erro`} className="campo__erro">
        <IconeErro />
        {erros[nome]}
      </span>
    ) : null;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        {props.modo === 'editar' && (
          <button
            type="button"
            className="botao-icone"
            aria-label="Voltar para os dados da obra"
            onClick={voltar}
          >
            <IconeVoltar />
          </button>
        )}
        <div className="cabecalho-tela__texto">
          <h1>{textos.titulo}</h1>
          {textos.sub && <p className="cabecalho-tela__sub">{textos.sub}</p>}
        </div>
        {props.modo === 'criar' && <SairDaConta formato="cabecalho" />}
      </header>

      <div className="pilha">
        {props.modo === 'criar' && props.avisoArquivada && !estado.tentativa && (
          <div className="aviso aviso--sucesso" role="status">
            <IconeOk />
            <p>Obra arquivada. Os dados continuam guardados.</p>
          </div>
        )}
        {estado.erro && !limite && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <p>{estado.erro}</p>
          </div>
        )}
        {estado.falha && (
          <div className="aviso aviso--erro" role="alert">
            <IconeErro />
            <div>
              <p className="aviso__titulo">{textos.falha}</p>
              <p>Confira a internet e tente de novo. O que você digitou continua aqui.</p>
            </div>
          </div>
        )}
        {limite && (
          <div className="aviso aviso--alerta" role="alert">
            <IconeAlerta />
            <div>
              <p className="aviso__titulo">{CONVITES.obras.titulo}</p>
              <p>{CONVITES.obras.texto}</p>
            </div>
          </div>
        )}

        <form
          key={estado.tentativa}
          ref={formRef}
          action={enviar}
          noValidate
          onChange={() => setAlterado(true)}
          aria-busy={enviando || undefined}
        >
          {props.modo === 'editar' && <input type="hidden" name="id" value={props.obraId} />}
          <fieldset className="pilha" disabled={enviando}>
            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-nome">
                Nome da obra
              </label>
              <input
                {...campo('nome')}
                className="campo__entrada"
                maxLength={200}
                placeholder="Ex.: Casa Rua das Acácias"
                autoComplete="off"
              />
              <span id="obra-nome-ajuda" className="campo__ajuda">
                Como vocês chamam a obra no dia a dia.
              </span>
              {erroDoCampo('nome')}
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-inicio">
                Início da obra
              </label>
              <input {...campo('inicio')} className="campo__entrada" type="date" />
              <span id="obra-inicio-ajuda" className="campo__ajuda">
                Hoje vem marcado. Pode ser uma data passada.
              </span>
              {erroDoCampo('inicio')}
            </div>

            <div className="separador">
              <span className="card__rotulo">Opcional · dá para preencher depois</span>
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-endereco">
                Endereço
              </label>
              <input
                {...campo('endereco')}
                className="campo__entrada"
                maxLength={200}
                autoComplete="street-address"
              />
              {erroDoCampo('endereco')}
            </div>

            <div className="campo">
              <label className="campo__rotulo" htmlFor="obra-valorPrevisto">
                Valor previsto (R$)
              </label>
              <input
                {...campo('valorPrevisto')}
                className="campo__entrada campo__entrada--valor"
                inputMode="decimal"
                autoComplete="off"
                onBlur={formatarValorAoSair}
              />
              <span id="obra-valorPrevisto-ajuda" className="campo__ajuda">
                Para comparar com o total gasto.
              </span>
              {erroDoCampo('valorPrevisto')}
            </div>
          </fieldset>

          <div className="barra-acoes">
            {limite ? (
              <Link className="botao botao--secundario" href="/obras">
                Ver as obras
              </Link>
            ) : (
              <button type="submit" className="botao" disabled={enviando} aria-busy={enviando || undefined}>
                {enviando ? textos.enviando : textos.botao}
              </button>
            )}
          </div>
        </form>
      </div>

      {conviteAberto && (
        <ConviteDoPro
          motivo="obras"
          testeUsado={props.plano.testeUsado}
          podeAssinar={props.plano.podeAssinar}
          secundario={{ rotulo: 'Arquivar uma obra', href: '/obras' }}
          onFechar={() => setConviteFechadoNa(estado.tentativa)}
        />
      )}

      {props.modo === 'editar' && (
        <dialog ref={descartarRef} className="dialogo" aria-labelledby="descartar-titulo">
          <div className="pilha">
            <h2 id="descartar-titulo">Descartar as alterações?</h2>
            <p>O que você mudou nesta tela não fica salvo.</p>
            <button
              type="button"
              className="botao botao--perigo"
              onClick={() => router.push(`/obras/${props.obraId}/dados`)}
            >
              Descartar
            </button>
            <button
              type="button"
              ref={continuarRef}
              className="botao botao--secundario"
              onClick={() => descartarRef.current?.close()}
            >
              Continuar editando
            </button>
          </div>
        </dialog>
      )}
    </main>
  );
}
