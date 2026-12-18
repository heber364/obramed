'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, useTransition, type PointerEvent } from 'react';
import {
  IconeAvancar,
  IconeCadeado,
  IconeCamera,
  IconeErro,
  IconeFechar,
  IconeGaleria,
  IconeOk,
  IconeVoltar,
} from '@/app/icones';
import { ConviteDoPro } from '@/app/planos/convite-do-pro';
import {
  avisoDeFotosQueFaltam,
  fotosQueFaltamParaAvisar,
  MENSAGEM_DE_FOTOS_DO_PLANO,
  ROTA_DO_PLANO,
  vagasDeFotos,
} from '@/app/planos/textos';
import { rotuloDoDia } from '@/lib/datas';
import { apagarFoto } from './acoes';
import {
  FotoRecusada,
  criarFilaDeEnvio,
  type ItemDaFila,
  type Preparada,
  type RetratoDaFila,
} from './fila-de-envio';
import { reduzirFoto } from './reduzir';
import {
  agruparPorDia,
  descricaoParaApagar,
  motivoDaRecusa,
  quandoFoiEnviada,
  rotuloDaFoto,
  textoDasFalhas,
  textoDasRecusas,
  textoDoEnvio,
  totalDeFotos,
  type FotoDaTela,
} from './textos';

const TIPOS_ACEITOS = 'image/jpeg,image/png,image/webp,image/heic,image/heif';

/** Sobe a foto já reduzida para a rota da app, com o progresso do envio. */
function subirPara(obraId: string) {
  return (p: Preparada, aoProgredir: (percentual: number) => void) =>
    new Promise<void>((ok, falha) => {
      const corpo = new FormData();
      corpo.append('foto', p.foto, 'foto.jpg');
      corpo.append('miniatura', p.miniatura, 'miniatura.jpg');
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `/obras/${obraId}/fotos/enviar`);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) aoProgredir(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onerror = () => falha(new Error('Sem internet.'));
      xhr.onload = () => {
        if (xhr.status === 201) return ok();
        let mensagem: string | undefined;
        try {
          const lido: unknown = JSON.parse(xhr.responseText);
          if (lido && typeof lido === 'object' && 'erro' in lido && typeof lido.erro === 'string')
            mensagem = lido.erro;
        } catch {
          // Sem JSON: provavelmente a sessão venceu e veio a tela de entrar.
        }
        if (xhr.status === 400) return falha(new FotoRecusada(mensagem ?? 'Não deu para ler essa foto.'));
        falha(new Error(mensagem ?? 'Entre de novo para enviar.'));
      };
      xhr.send(corpo);
    });
}

const SEM_FILA: RetratoDaFila = {
  itens: [],
  recusadas: [],
  total: 0,
  feitas: 0,
};

function faixaDoItem(item: ItemDaFila): string {
  switch (item.estado) {
    case 'fila':
      return 'Na fila';
    case 'preparando':
      return 'Preparando…';
    case 'enviando':
      return `Enviando ${item.progresso}%`;
    case 'falhou':
      return 'Não enviou';
  }
}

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
  const visor = useRef<HTMLDialogElement>(null);
  const confirmar = useRef<HTMLDialogElement>(null);
  const cancelar = useRef<HTMLButtonElement>(null);
  const fecharVisor = useRef<HTMLButtonElement>(null);
  const miniaturas = useRef(new Map<string, HTMLButtonElement>());
  const toqueInicial = useRef<number | undefined>(undefined);

  const [aberta, setAberta] = useState<number>();
  const [tentativaDaImagem, setTentativaDaImagem] = useState(0);
  const [imagemFalhou, setImagemFalhou] = useState(false);
  const [apagando, iniciarApagar] = useTransition();
  const [falhaAoApagar, setFalhaAoApagar] = useState(false);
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
    setAberta(indice);
    setTentativaDaImagem(0);
    setImagemFalhou(false);
    setApagada(false);
    visor.current?.showModal();
    fecharVisor.current?.focus();
  }

  function trocar(passo: 1 | -1) {
    if (aberta === undefined || fotos.length === 0) return;
    setAberta((aberta + passo + fotos.length) % fotos.length);
    setTentativaDaImagem(0);
    setImagemFalhou(false);
  }

  function aoFecharVisor() {
    const foto = aberta === undefined ? undefined : fotos[aberta];
    setAberta(undefined);
    if (foto) miniaturas.current.get(foto.id)?.focus();
  }

  function aoSoltar(e: PointerEvent) {
    const inicio = toqueInicial.current;
    toqueInicial.current = undefined;
    if (inicio === undefined) return;
    const dx = e.clientX - inicio;
    if (Math.abs(dx) > 50) trocar(dx < 0 ? 1 : -1);
  }

  function confirmarApagar() {
    const foto = aberta === undefined ? undefined : fotos[aberta];
    if (!foto) return;
    setFalhaAoApagar(false);
    iniciarApagar(async () => {
      try {
        const r = await apagarFoto(obraId, foto.id);
        if (!r.ok) return setFalhaAoApagar(true);
        confirmar.current?.close();
        visor.current?.close();
        setApagada(true);
      } catch {
        setFalhaAoApagar(true);
      }
    });
  }

  const grupos = agruparPorDia(fotos, hoje);
  const indicePorId = new Map(fotos.map((f, i) => [f.id, i]));
  const atual = aberta === undefined ? undefined : fotos[aberta];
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
            {!plano.soConsulta && (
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
