'use client';

import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useEffect, useRef, useState } from 'react';
import { IconeApagar, IconeErro, IconeFechar, IconeVoltar } from '@/app/icons';
import type { Categoria, TipoDeLancamento } from '@/domain/entities';
import { money as T } from '@/i18n/pt-BR/money';
import { formatarReais } from '@/lib/money';
import { alterarLancamento, lancar, type EstadoDoLancamento } from '../../financeiro/actions';
import { IconeDaCategoria } from '../../category-icon';
import { useFolhaDoLancar } from '../entry-sheet';
import { aplicarTecla, ehTecla, type Tecla } from '../keypad';
import { textoDoDescarte } from '../sheet-format';
import { CampoDaEtapa, type PropsDoCampoDaEtapa } from './stage-field';
import { DataDoLancamento } from './entry-date';

interface Estado extends EstadoDoLancamento {
  /** Não chegou ao servidor ou o servidor falhou. O valor digitado continua. */
  falha?: boolean;
  tentativa: number;
}

const TECLAS: { tecla: Tecla; rotulo?: string }[] = [
  { tecla: '1' },
  { tecla: '2' },
  { tecla: '3' },
  { tecla: '4' },
  { tecla: '5' },
  { tecla: '6' },
  { tecla: '7' },
  { tecla: '8' },
  { tecla: '9' },
  { tecla: '00', rotulo: T.flow.doubleZero },
  { tecla: '0' },
  { tecla: 'apagar', rotulo: T.flow.deleteLastDigit },
];

/** Lançamento que está sendo editado. Sem isto, a tela lança um novo. */
export interface Edicao {
  id: string;
  valorCentavos: number;
  data: string;
  descricao: string | null;
  /** Tipo e categoria salvos: trocar a categoria também é mudança. */
  tipo?: TipoDeLancamento;
  categoria?: Categoria;
}

export interface PropsDoFormularioDeValor {
  obraId: string;
  tipo: TipoDeLancamento;
  categoria: Categoria;
  rotuloDaCategoria: string;
  hoje: string;
  edicao?: Edicao;
  /** Campo Etapa (issue 105): só na despesa. */
  etapa?: PropsDoCampoDaEtapa;
}

/**
 * O valor de um lançamento (novo ou editado). Na página própria tem o
 * cabeçalho com voltar e ✕; dentro da folha do Lançar (issue 117) o título e o
 * ✕ são da folha, e o formulário avisa a folha quando a pessoa mudou algo.
 */
export function FormularioDeValor({
  obraId,
  tipo,
  categoria,
  rotuloDaCategoria,
  hoje,
  edicao,
  etapa,
}: PropsDoFormularioDeValor) {
  const folha = useFolhaDoLancar();
  const [centavos, setCentavos] = useState(edicao?.valorCentavos ?? 0);
  const [data, setData] = useState(edicao?.data ?? hoje);
  const [descricao, setDescricao] = useState(edicao?.descricao ?? '');
  const formRef = useRef<HTMLFormElement>(null);

  const suja =
    centavos !== (edicao?.valorCentavos ?? 0) ||
    data !== (edicao?.data ?? hoje) ||
    descricao !== (edicao?.descricao ?? '') ||
    (edicao?.categoria !== undefined && (edicao.categoria !== categoria || edicao.tipo !== tipo));
  const aviso = textoDoDescarte({ tipo, centavos, editando: Boolean(edicao) });
  useEffect(() => {
    folha?.informarMudanca({ suja, aviso });
  }, [folha, suja, aviso]);

  const [estado, enviar, enviando] = useActionState(
    async (anterior: Estado, form: FormData): Promise<Estado> => {
      const tentativa = anterior.tentativa + 1;
      try {
        const acao = edicao ? alterarLancamento : lancar;
        await folha?.antesDeSalvar();
        const resposta = { ...(await acao({}, form)), tentativa };
        folha?.depoisDeSalvar();
        return resposta;
      } catch (erro) {
        // O redirect depois de salvar chega como exceção do Next: deixa passar.
        unstable_rethrow(erro);
        folha?.depoisDeSalvar();
        return { falha: true, tentativa };
      }
    },
    { tentativa: 0 },
  );

  // Na edição, "trocar" leva à escolha de categoria, que volta para esta tela;
  // voltar e fechar levam ao detalhe, sem salvar.
  const detalhe = edicao && `/obras/${obraId}/financeiro/${edicao.id}`;
  const trocarCategoria = edicao
    ? `/obras/${obraId}/lancar?editar=${edicao.id}&tipo=${tipo}`
    : `/obras/${obraId}/lancar${tipo === 'receita' ? '?tipo=receita' : ''}`;
  const voltarPara = detalhe ?? trocarCategoria;
  const fecharPara = detalhe ?? `/obras/${obraId}/financeiro`;
  const zerado = centavos === 0;
  const sinal = tipo === 'receita' ? '+' : '−';
  const nomeDoTipo = tipo === 'receita' ? T.kind.income.lower : T.kind.expense.lower;

  // Teclado físico: números, Backspace e Enter. Fora do campo de descrição.
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement | null;
      // Dentro de outra folha (a escolha da etapa, o aviso de descarte), as
      // teclas são dela. A folha do Lançar é a deste formulário.
      if (
        alvo?.closest('input, textarea, select, dialog:not(.folha--lancar)') ||
        evento.ctrlKey ||
        evento.metaKey ||
        evento.altKey
      )
        return;
      if (enviando) return;
      if (evento.key === 'Backspace') {
        evento.preventDefault();
        setCentavos((c) => aplicarTecla(c, 'apagar'));
      } else if (ehTecla(evento.key) && evento.key !== 'apagar') {
        const tecla = evento.key;
        setCentavos((c) => aplicarTecla(c, tecla));
      } else if (evento.key === 'Enter' && !zerado) {
        evento.preventDefault();
        formRef.current?.requestSubmit();
      }
    }
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [enviando, zerado]);

  const erro = estado.falha ? T.flow.saveFailed : estado.erro;

  // Na página própria, "trocar" é um link comum: com navegação do Next, a rota
  // da categoria seria interceptada e abriria a folha por cima da página.
  const linkDeTrocar = folha ? (
    <Link
      href={trocarCategoria}
      replace
      aria-label={T.flow.changeCategoryAria(rotuloDaCategoria)}
      onClick={(e) => {
        e.preventDefault();
        folha.trocarPasso(trocarCategoria);
      }}
    >
      {T.flow.change}
    </Link>
  ) : (
    <a href={trocarCategoria} aria-label={T.flow.changeCategoryAria(rotuloDaCategoria)}>
      {T.flow.change}
    </a>
  );

  // Dentro da folha (bug do teste no iPhone de 20/12), só o meio rola e o
  // Salvar fica num rodapé fixo, fora da rolagem: o teclado do valor nunca
  // fica escondido atrás do botão, e o rodapé reserva a área segura.
  const corpo = (
    <>
      {erro && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <p>{erro}</p>
        </div>
      )}

      {edicao ? (
        <input type="hidden" name="id" value={edicao.id} />
      ) : (
        <input type="hidden" name="obraId" value={obraId} />
      )}
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="categoria" value={categoria} />
      <input type="hidden" name="valorCentavos" value={String(centavos)} />

      <p className="chip-escolhido">
        <IconeDaCategoria categoria={categoria} />
        <span>{rotuloDaCategoria}</span>
        {linkDeTrocar}
      </p>

      <div className="pilha pilha--estreita">
        <output
          className={`valor-saida${tipo === 'receita' ? ' valor-saida--entrada' : ''}`}
          aria-live="polite"
        >
          <span aria-hidden="true">{sinal}</span>
          <span className="so-leitor">{T.detail.amountOf(nomeDoTipo)} </span>
          <span className="card__cifrao">{T.currency}</span>
          {formatarReais(centavos)}
        </output>
        <p className="campo__ajuda">{zerado ? T.flow.touchNumbers : T.flow.lastTwoAreCents}</p>
      </div>

      <fieldset className="pilha" disabled={enviando}>
        <legend className="so-leitor">{T.flow.optional}</legend>
        <div className="opcionais">
          <DataDoLancamento data={data} hoje={hoje} aoTrocar={setData} />
        </div>
        {tipo === 'despesa' && etapa && <CampoDaEtapa {...etapa} />}
        {estado.erros?.etapaId && (
          <p className="campo__erro" role="alert">
            {estado.erros.etapaId}
          </p>
        )}
        <div className="campo">
          <label className="campo__rotulo" htmlFor="lancamento-descricao">
            {T.flow.descriptionLabel}
          </label>
          <input
            id="lancamento-descricao"
            name="descricao"
            className="campo__entrada"
            maxLength={120}
            value={descricao}
            onChange={(e) => setDescricao(e.currentTarget.value)}
            autoComplete="off"
            enterKeyHint="done"
          />
        </div>

        <div className="teclado-valor" role="group" aria-label={T.flow.keypadAria}>
          {TECLAS.map(({ tecla, rotulo }) => (
            <button
              key={tecla}
              type="button"
              className="teclado-valor__tecla"
              aria-label={rotulo}
              onClick={() => setCentavos((c) => aplicarTecla(c, tecla))}
            >
              {tecla === 'apagar' ? <IconeApagar /> : tecla}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  );

  const rodape = (
    <div className="barra-acoes">
      <button type="submit" className="botao" disabled={zerado || enviando} aria-busy={enviando || undefined}>
        {enviando
          ? T.flow.saving
          : zerado
            ? T.flow.typeAmount
            : estado.falha
              ? T.retry
              : edicao
                ? T.flow.saveChange
                : T.flow.save(nomeDoTipo)}
      </button>
    </div>
  );

  const formulario = folha ? (
    <form
      ref={formRef}
      action={enviar}
      noValidate
      aria-busy={enviando || undefined}
      className="folha__formulario"
    >
      <div className="folha__rolagem pilha">{corpo}</div>
      {rodape}
    </form>
  ) : (
    <form ref={formRef} action={enviar} noValidate aria-busy={enviando || undefined} className="pilha">
      {corpo}
      {rodape}
    </form>
  );

  if (folha) return formulario;

  return (
    <main>
      <header className="cabecalho-tela cabecalho-tela--com-acao">
        <Link
          className="botao-icone"
          href={voltarPara}
          aria-label={edicao ? T.flow.backWithoutSaving : T.flow.backToCategory}
        >
          <IconeVoltar />
        </Link>
        <div className="cabecalho-tela__texto">
          <h1>
            {edicao
              ? T.flow.editTitle(nomeDoTipo)
              : tipo === 'receita'
                ? T.kind.income.title
                : T.kind.expense.title}
          </h1>
        </div>
        <Link className="botao-icone" href={fecharPara} aria-label={T.flow.closeWithoutSaving}>
          <IconeFechar />
        </Link>
      </header>
      {formulario}
    </main>
  );
}
