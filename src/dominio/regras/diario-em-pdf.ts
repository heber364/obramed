import type { ArmazenamentoDeArquivos } from '../armazenamento';
import type { Arquivo, Clima, FuncaoDoDia, PresencaDoDia } from '../entidades';
import type { RepositoriosDaEmpresa } from '../repositorios';
import {
  ehDataValida,
  formatarData,
  horaEmSaoPaulo,
  hojeEmSaoPaulo,
  limitesDoMes,
  mesDe,
  nomeDoMes,
} from '@/lib/datas';
import { textoDasFuncoes } from './funcoes-do-dia';
import { planoVigente } from './planos';

// PDF do diário de obra (#74, board D2-pdf). Só do Pro (decisão do Héber em
// 18/12): o Grátis compartilha pelo link do dono. Aqui ficam o período, o
// plano e o que entra de cada dia; o desenho fica junto da rota.
//
// O PDF nunca leva valores nem lançamentos, e a equipe sai só por função,
// a não ser que quem gera marque "Nomes da equipe".

/** Período mais longo do PDF: a função da Vercel tem limite de tempo e memória. */
export const DIAS_NO_PDF_MAXIMO = 31;

/** Fotos de cada dia no PDF (D2-pdf-periodo: "até 4 por dia"). */
export const FOTOS_POR_DIA_NO_PDF = 4;

/**
 * Teto dos bytes de miniaturas lidas para um PDF. 31 dias × 4 miniaturas de
 * 400 px dão uns 5 MB; o teto só segura um caso fora do normal.
 */
export const BYTES_DE_FOTOS_MAXIMO = 24 * 1024 * 1024;

/** As opções da tela: o dia aberto, a semana dele, o mês dele ou duas datas. */
export type EscolhaDoPdf = 'dia' | 'semana' | 'mes' | 'datas';

export interface PedidoDoPeriodoDoPdf {
  escolha: EscolhaDoPdf;
  /** AAAA-MM-DD: o dia de onde a pessoa veio. Base de "dia", "semana" e "mês". */
  dia: string;
  /** Só para "datas", as duas inclusivas. */
  de?: string;
  ate?: string;
}

export interface PeriodoDoPdf {
  de: string;
  ate: string;
  /** "15/12/2026", "14/12 a 20/12/2026" ou "Dezembro 2026". */
  rotulo: string;
  /** Pedaço do nome do arquivo: "2026-12-15", "2026-12" ou "2026-12-14-a-2026-12-20". */
  sufixoDoArquivo: string;
}

export type ErroDoPeriodoDoPdf = 'datas-invalidas' | 'datas-invertidas' | 'periodo-longo';

const DIA_MS = 86_400_000;

function somarDias(data: string, n: number): string {
  return new Date(Date.parse(`${data}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10);
}

/** Quantos dias de `de` a `ate`, os dois inclusivos. */
export function diasNoPeriodo(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / DIA_MS) + 1;
}

/** "01/12 a 15/12/2026"; com anos diferentes, as duas datas inteiras. */
export function rotuloDeDuasDatas(de: string, ate: string): string {
  if (de === ate) return formatarData(de);
  const inicio = de.slice(0, 4) === ate.slice(0, 4) ? formatarData(de).slice(0, 5) : formatarData(de);
  return `${inicio} a ${formatarData(ate)}`;
}

/** A semana vai de domingo a sábado, como no board ("14 a 20/12" para a segunda 15/12). */
export function semanaDe(dia: string): { de: string; ate: string } {
  const domingo = somarDias(dia, -new Date(`${dia}T00:00:00Z`).getUTCDay());
  return { de: domingo, ate: somarDias(domingo, 6) };
}

export function resolverPeriodoDoPdf(
  pedido: PedidoDoPeriodoDoPdf,
): PeriodoDoPdf | { erro: ErroDoPeriodoDoPdf } {
  if (!ehDataValida(pedido.dia)) return { erro: 'datas-invalidas' };
  switch (pedido.escolha) {
    case 'dia':
      return {
        de: pedido.dia,
        ate: pedido.dia,
        rotulo: formatarData(pedido.dia),
        sufixoDoArquivo: pedido.dia,
      };
    case 'semana': {
      const { de, ate } = semanaDe(pedido.dia);
      return { de, ate, rotulo: rotuloDeDuasDatas(de, ate), sufixoDoArquivo: `${de}-a-${ate}` };
    }
    case 'mes': {
      const mes = mesDe(pedido.dia);
      return { ...limitesDoMes(mes), rotulo: nomeDoMes(mes), sufixoDoArquivo: mes };
    }
    case 'datas': {
      const { de, ate } = pedido;
      if (!de || !ate || !ehDataValida(de) || !ehDataValida(ate)) return { erro: 'datas-invalidas' };
      if (de > ate) return { erro: 'datas-invertidas' };
      if (diasNoPeriodo(de, ate) > DIAS_NO_PDF_MAXIMO) return { erro: 'periodo-longo' };
      return { de, ate, rotulo: rotuloDeDuasDatas(de, ate), sufixoDoArquivo: `${de}-a-${ate}` };
    }
  }
}

export interface OpcoesDoPdf {
  /** Fotos do dia, até FOTOS_POR_DIA_NO_PDF. Ligado por padrão. */
  fotos: boolean;
  /** Nome de quem veio. Desligado por padrão: sem nomes, só a função. */
  nomes: boolean;
}

export interface DiaNoPdf {
  data: string;
  clima: Clima;
  /** Total de pessoas na obra no dia. */
  equipe: number;
  /** "1 mestre de obras, 2 pedreiros e 1 ajudante"; vazio quando ninguém foi marcado. */
  linhaDaEquipe: string;
  servicos: string;
  /** As fotos que entram, já no limite por dia. */
  fotos: Arquivo[];
}

export interface DiarioEmPdf {
  obra: string;
  periodo: PeriodoDoPdf;
  /** Do mais recente para o mais antigo, como a linha do tempo. */
  dias: DiaNoPdf[];
  totalDeFotos: number;
  /** "16/12/2026, 18h10" em São Paulo. */
  geradoEm: string;
}

export type ResultadoDoPdf =
  | { situacao: 'pronto'; diario: DiarioEmPdf }
  /** Obra arquivada, de outra empresa ou que não existe: a mesma resposta. */
  | { situacao: 'sem_obra' }
  | { situacao: 'so_pro' };

/** Agrupa quem veio por função, a mais numerosa primeiro: "2 pedreiros, 1 servente". */
export function funcoesDoDia(presencas: readonly PresencaDoDia[]): FuncaoDoDia[] {
  const contagem = new Map<string, FuncaoDoDia>();
  for (const p of presencas) {
    const chave = p.funcao.trim().toLocaleLowerCase('pt-BR');
    const atual = contagem.get(chave);
    if (atual) atual.quantidade += 1;
    else contagem.set(chave, { funcao: p.funcao.trim(), quantidade: 1 });
  }
  return [...contagem.values()].sort(
    (a, b) => b.quantidade - a.quantidade || a.funcao.localeCompare(b.funcao, 'pt-BR'),
  );
}

/** "Ana (pedreira), Bruno (servente) e 2 ajudantes", só quando pedem os nomes. */
export function linhaComNomes(
  presencas: readonly PresencaDoDia[],
  nomes: ReadonlyMap<string, string>,
  equipe: number,
): string {
  if (presencas.length === 0) return '';
  const partes = presencas.map((p) => {
    const nome = nomes.get(p.pessoaId);
    return nome ? `${nome} (${p.funcao.trim().toLocaleLowerCase('pt-BR')})` : p.funcao.trim();
  });
  const avulsos = equipe - presencas.length;
  if (avulsos > 0) partes.push(avulsos === 1 ? '1 ajudante' : `${avulsos} ajudantes`);
  return partes.length === 1 ? partes[0]! : `${partes.slice(0, -1).join(', ')} e ${partes.at(-1)}`;
}

/** "16/12/2026, 18h10". */
export function momentoDeGeracao(agora: Date): string {
  return `${formatarData(hojeEmSaoPaulo(agora))}, ${horaEmSaoPaulo(agora)}`;
}

/**
 * Junta o diário da obra no período, dentro de `naEmpresa`. O plano é
 * conferido aqui, no servidor, antes de ler qualquer dia: o Grátis recebe
 * `so_pro` mesmo chamando a rota direto.
 */
export async function montarDiarioEmPdf(
  repos: RepositoriosDaEmpresa,
  obraId: string,
  periodo: PeriodoDoPdf,
  opcoes: OpcoesDoPdf,
  agora: Date,
): Promise<ResultadoDoPdf> {
  if (planoVigente(await repos.assinatura.daEmpresa(), agora) !== 'pro') return { situacao: 'so_pro' };
  const obra = await repos.obras.buscar(obraId);
  if (!obra || obra.arquivadaEm) return { situacao: 'sem_obra' };

  // O período tem no máximo 31 dias, então 31 registros antes do dia seguinte ao fim cobrem todos.
  const registros = (
    await repos.diario.listar(obra.id, { antesDe: somarDias(periodo.ate, 1), limite: DIAS_NO_PDF_MAXIMO })
  ).filter((r) => r.data >= periodo.de && r.data <= periodo.ate);

  const nomes = opcoes.nomes
    ? new Map((await repos.equipe.listar({ comArquivadas: true })).map((p) => [p.id, p.nome]))
    : new Map<string, string>();

  const dias: DiaNoPdf[] = [];
  for (const r of registros) {
    const presencas = await repos.equipe.presencasDoRegistro(r.id);
    const fotos = opcoes.fotos
      ? (await repos.arquivos.listarDoDia(obra.id, r.data)).slice(0, FOTOS_POR_DIA_NO_PDF)
      : [];
    dias.push({
      data: r.data,
      clima: r.clima,
      equipe: r.equipe,
      linhaDaEquipe: opcoes.nomes
        ? linhaComNomes(presencas, nomes, r.equipe)
        : textoDasFuncoes(funcoesDoDia(presencas), r.equipe),
      servicos: r.servicos,
      fotos,
    });
  }

  return {
    situacao: 'pronto',
    diario: {
      obra: obra.nome,
      periodo,
      dias,
      totalDeFotos: dias.reduce((soma, d) => soma + d.fotos.length, 0),
      geradoEm: momentoDeGeracao(agora),
    },
  };
}

/** Bytes de uma miniatura que o PDF sabe embutir (o PDFKit só lê JPEG e PNG). */
export interface FotoParaOPdf {
  bytes: Uint8Array;
}

async function lerTudo(fluxo: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const partes: Uint8Array[] = [];
  let total = 0;
  const leitor = fluxo.getReader();
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value);
    total += value.length;
  }
  const saida = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    saida.set(p, pos);
    pos += p.length;
  }
  return saida;
}

/**
 * Lê as miniaturas (400 px, já reduzidas no celular) das fotos que entram,
 * algumas de cada vez. Foto que falta no armazenamento, ou em formato que o
 * PDF não lê, fica de fora sem derrubar o PDF.
 */
export async function lerFotosDoPdf(
  armazenamento: ArmazenamentoDeArquivos,
  fotos: readonly Arquivo[],
  aoMesmoTempo = 6,
): Promise<Map<string, FotoParaOPdf>> {
  const lidas = new Map<string, FotoParaOPdf>();
  const fila = fotos.filter((f) => f.tipoMiniatura === 'image/jpeg' || f.tipoMiniatura === 'image/png');
  let bytesLidos = 0;
  let proxima = 0;
  async function trabalhar(): Promise<void> {
    while (proxima < fila.length) {
      const foto = fila[proxima++]!;
      if (bytesLidos + foto.tamanhoMiniatura > BYTES_DE_FOTOS_MAXIMO) continue;
      bytesLidos += foto.tamanhoMiniatura;
      try {
        const objeto = await armazenamento.ler(foto.chaveMiniatura);
        if (objeto) lidas.set(foto.id, { bytes: await lerTudo(objeto.bytes) });
      } catch {
        // Uma foto que não veio não impede o resto do PDF.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, aoMesmoTempo) }, trabalhar));
  return lidas;
}
