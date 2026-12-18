'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { IconeCadeado, IconeCamera, IconeErro, IconeFechar, IconeGaleria, IconeOk } from '@/app/icones';
import { ConviteDoPro } from '@/app/planos/convite-do-pro';
import {
  avisoDeFotosQueFaltam,
  fotosQueFaltamParaAvisar,
  MENSAGEM_DE_FOTOS_DO_PLANO,
  ROTA_DO_PLANO,
  vagasDeFotos,
} from '@/app/planos/textos';
import { rotuloDoDia } from '@/lib/datas';
import { criarFilaDeEnvio, type RetratoDaFila } from './fila-de-envio';
import { reduzirFoto } from './reduzir';
import { subirPara } from './subir';
import { VisorDeFotos, type ControleDoVisor } from './visor-de-fotos';
import {
  TIPOS_ACEITOS,
  agruparPorDia,
  faixaDoItem,
  motivoDaRecusa,
  rotuloDaFoto,
  textoDasFalhas,
  textoDasRecusas,
  textoDoEnvio,
  totalDeFotos,
  type FotoDaTela,
} from './textos';

const SEM_FILA: RetratoDaFila = {
  itens: [],
  recusadas: [],
  total: 0,
  feitas: 0,
};

/** O que o plano diz das fotos desta obra (#75). */
export interface PlanoDasFotos {
  limiteDeFotos: number | null;
  testeUsado: boolean;
  podeAssinar: boolean;
  /** Obra só para consulta: vê as fotos, não sobe nem apaga. */
  soConsulta: boolean;
}

export function FotosDaObra({
  obraId,
  hoje,
  fotos,
  plano,
}: {
  obraId: string;
  hoje: string;
  fotos: FotoDaTela[];
  plano: PlanoDasFotos;
}) {
  const router = useRouter();
  const [, atualizarGrade] = useTransition();
  const [fila] = useState(() =>
    criarFilaDeEnvio({
      preparar: reduzirFoto,
      subir: subirPara(obraId),
      aoEnviar: () => atualizarGrade(() => router.refresh()),
      soltarPrevia: (url) => URL.revokeObjectURL(url),
    }),
  );
  const envio = useSyncExternalStore(fila.assinar, fila.retrato, () => SEM_FILA);

  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const visor = useRef<ControleDoVisor>(null);
  const miniaturas = useRef(new Map<string, HTMLButtonElement>());
  const [apagada, setApagada] = useState(false);
  const [conviteAberto, setConviteAberto] = useState(false);
  const [avisoDispensado, setAvisoDispensado] = useState(false);

  // Sair da página no meio do envio perde as fotos que faltam: o navegador avisa.
  const enviando = envio.itens.length > 0;
  useEffect(() => {
    if (!enviando) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [enviando]);

  function escolher(lista: FileList | null) {
    if (!lista || lista.length === 0) return;
    const aceitos: { nome: string; arquivo: Blob; previa: string }[] = [];
    const recusados: { nome: string; motivo: string }[] = [];
    let vagas = vagasDeFotos(plano.limiteDeFotos, fotos.length, envio.itens.length);
    let passou = false;
    for (const arquivo of Array.from(lista)) {
      const motivo = motivoDaRecusa(arquivo);
      if (motivo) recusados.push({ nome: arquivo.name, motivo });
      else if (vagas === 0) {
        recusados.push({ nome: arquivo.name, motivo: MENSAGEM_DE_FOTOS_DO_PLANO });
        passou = true;
      } else {
        aceitos.push({ nome: arquivo.name, arquivo, previa: URL.createObjectURL(arquivo) });
        if (vagas !== null) vagas -= 1;
      }
    }
    setApagada(false);
    fila.adicionar(aceitos, recusados);
    // Escolheu mais fotos do que cabem no Grátis: o convite explica por quê.
    if (passou) setConviteAberto(true);
  }

  /** Sem vaga no plano, tocar em "Tirar foto" ou "Galeria" abre o convite do Pro. */
  function escolherPor(entrada: React.RefObject<HTMLInputElement | null>) {
    if (vagasDeFotos(plano.limiteDeFotos, fotos.length, envio.itens.length) === 0) setConviteAberto(true);
    else entrada.current?.click();
  }

  function abrir(indice: number) {
    setApagada(false);
    visor.current?.abrir(indice);
  }

  const grupos = agruparPorDia(fotos, hoje);
  const indicePorId = new Map(fotos.map((f, i) => [f.id, i]));
  const falhas = envio.itens.filter((i) => i.estado === 'falhou');
  const vazia = fotos.length === 0 && envio.itens.length === 0;
  const recusa = textoDasRecusas(envio.recusadas.length, envio.total);
  const faltam = avisoDispensado ? null : fotosQueFaltamParaAvisar(plano.limiteDeFotos, fotos.length);

  // As fotos que estão subindo entram no topo do grupo de hoje.
  const pendentes = envio.itens.map((item) => (
    <li key={`envio-${item.uid}`}>
      <span className={`foto-miniatura${item.estado === 'falhou' ? ' foto-miniatura--falhou' : ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:), sem otimização */}
        <img src={item.previa} alt={`Foto escolhida ${item.nome}`} />
        <span className="foto-miniatura__estado">
          {item.estado === 'falhou' && <IconeErro />}
          {faixaDoItem(item)}
          {item.estado === 'enviando' && (
            <span className="progresso progresso--fina" aria-hidden="true">
              <span className="progresso__barra" style={{ width: `${item.progresso}%` }} />
            </span>
          )}
        </span>
      </span>
    </li>
  ));

  return (
    <div className="pilha">
      {faltam !== null && !plano.soConsulta && (
        <div className="faixa-do-plano faixa-do-plano--cartao" role="status">
          <IconeCamera />
          <div className="faixa-do-plano__texto">
            <p>{avisoDeFotosQueFaltam(faltam)}</p>
            <Link href={ROTA_DO_PLANO}>Ver o Pro</Link>
          </div>
          <button
            type="button"
            className="botao-icone"
            aria-label="Fechar o aviso"
            onClick={() => setAvisoDispensado(true)}
          >
            <IconeFechar />
          </button>
        </div>
      )}

      {apagada && (
        <div className="aviso aviso--sucesso" role="status">
          <IconeOk />
          <p>Foto apagada.</p>
        </div>
      )}

      {envio.total > 0 && falhas.length < envio.itens.length && (
        <div className="aviso" role="status" aria-live="polite">
          <IconeCamera />
          <div>
            <p className="aviso__titulo">{textoDoEnvio(envio.feitas, envio.total)}</p>
            <p>Pode continuar usando o app.</p>
          </div>
        </div>
      )}

      {falhas.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div className="pilha pilha--estreita">
            <p>
              {textoDasFalhas(falhas.length)} {falhas[0]?.erro}
            </p>
            <button type="button" className="botao botao--secundario" onClick={() => fila.tentarDeNovo()}>
              Tentar
            </button>
          </div>
        </div>
      )}

      {envio.recusadas.length > 0 && (
        <div className="aviso aviso--erro" role="alert">
          <IconeErro />
          <div className="pilha pilha--estreita">
            <p className="aviso__titulo">{recusa.titulo}</p>
            {envio.itens.length > 0 && <p>{recusa.detalhe}</p>}
            <ul className="recusas">
              {envio.recusadas.map((r, i) => (
                <li key={i}>
                  <strong>{r.nome}</strong>: {r.motivo}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="botao botao--secundario"
              onClick={() => fila.esquecerRecusadas()}
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      {vazia ? (
        <div className="vazio">
          <span className="vazio__icone">
            <IconeCamera />
          </span>
          <p className="vazio__titulo">Nenhuma foto ainda</p>
          <p>Fotografe o que foi feito hoje. As fotos ficam guardadas por dia e depois entram no diário.</p>
          <p className="nota-privacidade">
            <IconeCadeado />
            Só quem tem acesso à obra vê as fotos. A localização gravada na foto é apagada antes de guardar.
          </p>
        </div>
      ) : (
        <>
          <p className="resumo-filtro">{totalDeFotos(fotos.length)}</p>
          {grupos[0]?.data !== hoje && pendentes.length > 0 && (
            <section className="grupo-dia" aria-label={rotuloDoDia(hoje, hoje)}>
              <h2 className="grupo-dia__titulo">{rotuloDoDia(hoje, hoje)}</h2>
              <ul className="fotos-grade">{pendentes}</ul>
            </section>
          )}
          {grupos.map((grupo) => (
            <section key={grupo.data} className="grupo-dia" aria-label={grupo.rotulo}>
              <h2 className="grupo-dia__titulo">{grupo.rotulo}</h2>
              <ul className="fotos-grade">
                {grupo.data === hoje && pendentes}
                {grupo.fotos.map((foto, i) => (
                  <li key={foto.id}>
                    <button
                      ref={(el) => {
                        if (el) miniaturas.current.set(foto.id, el);
                        else miniaturas.current.delete(foto.id);
                      }}
                      type="button"
                      className="foto-miniatura"
                      aria-label={rotuloDaFoto(i + 1, foto)}
                      onClick={() => abrir(indicePorId.get(foto.id) ?? 0)}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- rota da app com sessão, sem otimização */}
                      <img src={`/fotos/${foto.id}/miniatura`} alt="" loading="lazy" decoding="async" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      <input
        ref={camera}
        className="so-leitor"
        type="file"
        accept={TIPOS_ACEITOS}
        capture="environment"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          escolher(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
      <input
        ref={galeria}
        className="so-leitor"
        type="file"
        accept={TIPOS_ACEITOS}
        multiple
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          escolher(e.currentTarget.files);
          e.currentTarget.value = '';
        }}
      />
      <div className="barra-acoes barra-acoes--sobre-barra-inferior barra-acoes--dupla">
        <button
          type="button"
          className="botao"
          disabled={plano.soConsulta}
          onClick={() => escolherPor(camera)}
        >
          <IconeCamera />
          Tirar foto
        </button>
        <button
          type="button"
          className="botao botao--secundario"
          disabled={plano.soConsulta}
          onClick={() => escolherPor(galeria)}
        >
          <IconeGaleria />
          Galeria
        </button>
      </div>

      <VisorDeFotos
        ref={visor}
        obraId={obraId}
        fotos={fotos}
        aoFechar={(foto) => foto && miniaturas.current.get(foto.id)?.focus()}
        aoApagar={() => setApagada(true)}
        podeApagar={!plano.soConsulta}
      />
      {conviteAberto && (
        <ConviteDoPro
          motivo="fotos"
          testeUsado={plano.testeUsado}
          podeAssinar={plano.podeAssinar}
          onFechar={() => setConviteAberto(false)}
        />
      )}
    </div>
  );
}
